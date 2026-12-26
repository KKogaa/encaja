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

async function* openHomes(
  ownerId: string,
  { threadId, runId, understood, notes, needs }: Found,
  { pay, save, signal }: { pay: boolean; save: boolean; signal: AbortSignal },
): AsyncGenerator<ChatEvent> {
  yield { type: EventType.STEP_STARTED, stepName: "search" };
  try {
    if (save) await saveSearch(ownerId, needs);
    if (signal.aborted) return;
    const opening = await openShortlistFor(ownerId, needs, pay);
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood,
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

function firstTrySaved(
  { forwardedProps, state }: ChatRequest,
  saved: Needs,
): boolean {
  if (!forwardedProps.retry) return false;
  return !state?.needs || requestFor(state.needs) !== requestFor(saved);
}

async function* eventsFor(
  ownerId: string,
  request: ChatRequest,
  text: string,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId, forwardedProps, state } = request;
  const { intent, pay = false } = forwardedProps;
  const asRead = (needs: Needs): Found => ({
    threadId,
    runId,
    understood: { draft: needs, uncovered: [], ignored: [] },
    needs,
  });

  if (intent === "restore" && state?.needs) {
    yield* openHomes(ownerId, asRead(state.needs), {
      pay: false,
      save: true,
      signal,
    });
    return;
  }

  const stored = await getOwnNeeds(ownerId);
  const saved = stored.status === "saved" ? stored.needs : undefined;
  if (saved && (intent === "show" || firstTrySaved(request, saved))) {
    yield* openHomes(ownerId, asRead(saved), { pay, save: false, signal });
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
