import "server-only";
import { EventType } from "@ag-ui/core";
import { getCredits } from "@/modules/credits/data";
import { getOwnNeeds, saveSearch } from "@/modules/needs/data";
import type { Needs } from "@/modules/needs/schema";
import {
  openShortlistFor,
  requestFor,
  type Opening,
} from "@/modules/shortlist/own-shortlist";
import {
  protocolVersion,
  type ChatCredits,
  type ChatRequest,
  type ChatResult,
  type ChatState,
} from "./contract";
import type { ChatEvent } from "./events";
import {
  changeRun,
  describeRun,
  runError,
  successFinish,
  type Found,
} from "./visitor-run";

async function creditsOf(ownerId: string): Promise<ChatCredits> {
  const { balance, priceFrom, freeRefinements, refinementsPerCredit } =
    await getCredits(ownerId, "shortlist");
  return { balance, priceFrom, freeRefinements, refinementsPerCredit };
}

function resultOf(needs: Needs, opening: Opening): ChatResult {
  switch (opening.status) {
    case "delivered":
      return {
        status: "shortlist",
        needs,
        shortlist: opening.result,
        charge: opening.charge,
      };
    case "no_match":
      return { status: "nothing", needs, shortlist: opening.shortlist };
    case "homes_unavailable":
      return { status: "homes_unavailable", needs };
    default:
      return { status: "refused", needs, reason: opening.status };
  }
}

type Opened = Omit<Found, "understood"> & Pick<ChatState, "understood">;

type OpeningTerms = {
  pay: boolean;
  save: boolean;
  onlyIfPaid?: boolean;
  signal: AbortSignal;
};

async function* openHomes(
  ownerId: string,
  { threadId, runId, understood, notes, needs }: Opened,
  { pay, save, onlyIfPaid, signal }: OpeningTerms,
): AsyncGenerator<ChatEvent> {
  yield { type: EventType.STEP_STARTED, stepName: "search" };
  try {
    if (save) await saveSearch(ownerId, needs);
    if (signal.aborted) return;
    const opening = await openShortlistFor(ownerId, needs, pay, onlyIfPaid);
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        ...(understood && { understood }),
        ...(notes && { notes }),
        result: resultOf(needs, opening),
        credits: await creditsOf(ownerId),
      } satisfies ChatState,
    };
  } catch (error) {
    console.error(
      "Chat opening failed",
      error instanceof Error ? error.name : "error",
    );
    yield { type: EventType.STEP_FINISHED, stepName: "search" };
    yield runError("search_failed");
    return;
  }
  yield { type: EventType.STEP_FINISHED, stepName: "search" };
  yield successFinish(threadId, runId);
}

function shownOnPage({ state }: ChatRequest, saved: Needs): boolean {
  if (!state?.needs) return false;
  return requestFor(state.needs) === requestFor(saved);
}

async function* eventsFor(
  ownerId: string,
  request: ChatRequest,
  text: string,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId, forwardedProps, state } = request;
  const { intent, pay = false, retry = false } = forwardedProps;

  if (intent === "restore" && state?.needs) {
    await saveSearch(ownerId, state.needs);
    yield { type: EventType.STATE_SNAPSHOT, snapshot: {} };
    yield successFinish(threadId, runId);
    return;
  }

  const stored = await getOwnNeeds(ownerId);
  const saved = stored.status === "saved" ? stored.needs : undefined;
  const shown = saved !== undefined && shownOnPage(request, saved);
  if (saved && intent === "show" && shown) {
    const opened = { threadId, runId, needs: saved };
    yield* openHomes(ownerId, opened, { pay, save: false, signal });
    return;
  }
  if (saved && (intent === "show" || (retry && !shown))) {
    const understood = { draft: saved, uncovered: [], ignored: [] };
    yield* openHomes(
      ownerId,
      { threadId, runId, understood, needs: saved },
      { pay, save: false, onlyIfPaid: intent === "show", signal },
    );
    return;
  }
  if (intent === "show") {
    yield runError("search_failed");
    return;
  }

  const saveAndOpen = (found: Found) =>
    openHomes(ownerId, found, { pay, save: true, signal });
  if (intent === "change" && saved) {
    yield* changeRun(request, text, saved, saveAndOpen);
    return;
  }
  yield* describeRun(request, text, saveAndOpen);
}

export async function* accountRun(
  ownerId: string,
  request: ChatRequest,
  text: string,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  yield {
    type: EventType.RUN_STARTED,
    threadId: request.threadId,
    runId: request.runId,
    protocolVersion,
  };
  const credits = await creditsOf(ownerId);
  for await (const event of eventsFor(ownerId, request, text, signal))
    yield event.type === EventType.STATE_SNAPSHOT
      ? { ...event, snapshot: { credits, ...event.snapshot } }
      : event;
}
