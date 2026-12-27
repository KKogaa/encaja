import "server-only";
import { randomUUID } from "node:crypto";
import { EventType } from "@ag-ui/core";
import { listDistricts } from "@/modules/districts/data";
import { readDescription } from "@/modules/needs/read-description";
import type { DraftNeeds, ReadNeeds } from "@/modules/needs/reading";
import {
  isMismatched,
  mismatchQuestion,
  toPurchaseDraft,
} from "@/modules/needs/operation";
import {
  isPurchase,
  operationOf,
  type Needs,
  type Operation,
  type PurchaseNeeds,
  type SearchNeeds,
} from "@/modules/needs/schema";
import { adjustConfig } from "@/modules/shortlist/adjust-config";
import { applyRequest } from "@/modules/shortlist/apply-request";
import { changedNeeds } from "@/modules/shortlist/compare-shortlists";
import { readChange } from "@/modules/shortlist/read-change";
import { rankSalesFor } from "@/modules/shortlist/own-sales";
import { selectShared } from "@/modules/shortlist/select-shared";
import { chatLimits } from "./config";
import { protocolVersion, type ChatRequest, type ChatState } from "./contract";
import type { ChatEvent } from "./events";
import { missingNeeds, questionFor } from "./missing-needs";
import { searchCall } from "./search-call";

type Understood = NonNullable<ChatState["understood"]>;

function understoodFrom(reading: ReadNeeds, operation: Operation): Understood {
  const { draft, ignored } =
    operation === "buy" ? toPurchaseDraft(reading) : reading;
  return { draft, uncovered: reading.uncovered, ignored };
}

export function runError(code: "read_failed" | "search_failed"): ChatEvent {
  return {
    type: EventType.RUN_ERROR,
    message: "The run failed",
    code,
  };
}

function interruptFinish(
  threadId: string,
  runId: string,
  message: string,
): ChatEvent {
  return {
    type: EventType.RUN_FINISHED,
    threadId,
    runId,
    outcome: {
      type: "interrupt",
      interrupts: [
        {
          id: randomUUID(),
          reason: "input_required",
          message,
        },
      ],
    },
  };
}

export function successFinish(threadId: string, runId: string): ChatEvent {
  return {
    type: EventType.RUN_FINISHED,
    threadId,
    runId,
    outcome: { type: "success" },
  };
}

export type Found = {
  threadId: string;
  runId: string;
  understood: Understood;
  notes?: string[];
  needs: SearchNeeds;
};

export type Opened = Omit<Found, "understood"> & Pick<ChatState, "understood">;

export type Search = (found: Found) => AsyncGenerator<ChatEvent>;

async function selectionResult(needs: Needs): Promise<ChatState["result"]> {
  const selection = await selectShared(needs);
  return {
    status: "selection",
    needs,
    homes: selection.homes,
    leftOut: selection.leftOut,
    extractoUnavailable: selection.extractoUnavailable,
    rate: selection.rate,
    ...(selection.alternatives && { alternatives: selection.alternatives }),
  };
}

async function salesResult(needs: PurchaseNeeds): Promise<ChatState["result"]> {
  const { sales, salesUnavailable } = await rankSalesFor(needs, "free");
  if (salesUnavailable) return { status: "homes_unavailable", needs };
  return { status: "sales", needs, sales };
}

async function* searchShared({
  threadId,
  runId,
  understood,
  notes,
  needs,
}: Opened): AsyncGenerator<ChatEvent> {
  yield { type: EventType.STEP_STARTED, stepName: "search" };

  let result: ChatState["result"];
  try {
    result = isPurchase(needs)
      ? await salesResult(needs)
      : await selectionResult(needs);
  } catch (error) {
    console.error(
      "Chat search failed",
      error instanceof Error ? error.name : "error",
    );
    yield { type: EventType.STEP_FINISHED, stepName: "search" };
    yield runError("search_failed");
    return;
  }

  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: {
      ...(understood && { understood }),
      ...(notes && { notes }),
      result,
    } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "search" };
  yield successFinish(threadId, runId);
}

export async function* describeRun(
  request: ChatRequest,
  text: string,
  search: Search,
): AsyncGenerator<ChatEvent> {
  const reading = yield* readRun(request, text);
  if (!reading) return;
  yield* searchReading(request, reading, search);
}

type Readable = Exclude<
  Awaited<ReturnType<typeof readDescription>>,
  { status: "failed" }
>;

async function* readRun(
  request: ChatRequest,
  text: string,
): AsyncGenerator<ChatEvent, Readable | undefined> {
  const followUp = request.resume?.[0]?.payload;

  yield { type: EventType.STEP_STARTED, stepName: "read" };

  let reading: Awaited<ReturnType<typeof readDescription>>;
  try {
    reading = await readDescription({ text, followUp });
  } catch (error) {
    console.error(
      "Chat reading failed",
      error instanceof Error ? error.name : "error",
    );
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield runError("read_failed");
    return;
  }

  if (reading.status === "failed") {
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield runError("read_failed");
    return;
  }
  return reading;
}

function partialOf(reading: Readable): ReadNeeds {
  return reading.status === "question" ? reading.partial : reading;
}

function chosenOperation(
  request: ChatRequest,
  stated: Operation | undefined,
  saved?: SearchNeeds,
): Operation {
  const onPage = request.forwardedProps.operation;
  return stated ?? onPage ?? (saved ? operationOf(saved) : "rent");
}

async function* searchReading(
  request: ChatRequest,
  reading: Readable,
  search: Search,
  saved?: SearchNeeds,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId } = request;
  const followUp = request.resume?.[0]?.payload;
  const partial = partialOf(reading);
  const operation = chosenOperation(request, partial.operation, saved);
  const { budget } = partial.draft;
  const mismatched = isMismatched(operation, partial.period);
  const read = understoodFrom(partial, operation);
  const understood = mismatched
    ? { ...read, draft: withoutBudget(read.draft) }
    : read;
  const missing = missingNeeds(understood.draft);

  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: { understood } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "read" };

  if (!followUp && mismatched && budget) {
    const stated = partial.operation !== undefined;
    yield interruptFinish(
      threadId,
      runId,
      mismatchQuestion(operation, stated, budget),
    );
    return;
  }

  if (!followUp) {
    const districts = missing.includes("districts")
      ? await listDistricts()
      : [];
    const question = questionFor(
      missing,
      districts,
      reading.status === "question" ? reading.question : null,
      chatLimits.maxQuestionLength,
      operation,
    );
    if (question) {
      yield interruptFinish(threadId, runId, question);
      return;
    }
  }

  if (missing.length > 0) {
    yield { type: EventType.STEP_STARTED, stepName: "search" };
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood,
        result: { status: "incomplete", missing },
      } satisfies ChatState,
    };
    yield { type: EventType.STEP_FINISHED, stepName: "search" };
    yield successFinish(threadId, runId);
    return;
  }

  yield* searchCall(
    { threadId, runId, understood, needs: understood.draft as SearchNeeds },
    search,
  );
}

function withoutBudget(draft: DraftNeeds): DraftNeeds {
  return Object.fromEntries(
    Object.entries(draft).filter(([key]) => key !== "budget"),
  ) as DraftNeeds;
}

const buyingWords =
  /\b(compra(r(me|nos|lo|la)?|ndo|mos)?|compro|(a la|en|de) venta|adquirir(lo|la)?|adquiero)\b/i;
const currencyWords = /soles|s\/|d[oó]lar|usd|\$/i;
const relativeAmount =
  /\d\s*(mil|k)?\s*(d[oó]lares|soles)?\s+(más(?!\s+o\s+menos)|menos)(?![a-záéíóú])|\b(s[uú]be|b[aá]ja|aumenta|reduce)(le|lo)?(\s+[^\d]*\ben)?\s+(US\$|S\/|\$)?\s*\d/i;

function statedChange(
  draft: DraftNeeds,
  current: PurchaseNeeds,
  said: string,
): DraftNeeds {
  if (relativeAmount.test(said)) return withoutBudget(draft);
  const { budget } = draft;
  if (!budget || currencyWords.test(said)) return draft;
  const { currency } = current.budget;
  return { ...draft, budget: { ...budget, currency } } as DraftNeeds;
}

function cannotAdjustAsMonthlyRent(
  request: ChatRequest,
  text: string,
  current: SearchNeeds,
): boolean {
  const answer = request.resume?.[0]?.payload.answer ?? "";
  return (
    isPurchase(current) ||
    chosenOperation(request, undefined, current) !== operationOf(current) ||
    buyingWords.test(`${text} ${answer}`)
  );
}

const nothingToChangeInPurchase =
  "Escribe el nuevo precio total máximo, distrito o lo que quieres cambiar.";

async function* mergeRun(
  request: ChatRequest,
  text: string,
  current: SearchNeeds,
  search: Search,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId } = request;
  const reading = yield* readRun(request, text);
  if (!reading) return;
  const partial = partialOf(reading);
  const operation = chosenOperation(request, partial.operation, current);
  const mismatched = isMismatched(operation, partial.period);
  if (!isPurchase(current) || operation !== "buy" || mismatched) {
    yield* searchReading(request, reading, search, current);
    return;
  }

  const { draft, ignored } = understoodFrom(partial, operation);
  const said = `${text} ${request.resume?.[0]?.payload.answer ?? ""}`;
  const needs = {
    ...current,
    ...statedChange(draft, current, said),
  } as PurchaseNeeds;
  const understood = { draft: needs, uncovered: partial.uncovered, ignored };
  const changed = JSON.stringify(needs) !== JSON.stringify(current);
  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: {
      understood,
      ...(!changed && {
        notes: [nothingToChangeInPurchase],
        result: { status: "unchanged" },
      }),
    } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "read" };
  if (!changed) {
    yield successFinish(threadId, runId);
    return;
  }
  yield* searchCall({ threadId, runId, understood, needs }, search);
}

export async function* changeRun(
  request: ChatRequest,
  text: string,
  currentNeeds: SearchNeeds,
  search: Search,
): AsyncGenerator<ChatEvent> {
  if (cannotAdjustAsMonthlyRent(request, text, currentNeeds)) {
    yield* mergeRun(request, text, currentNeeds, search);
    return;
  }
  const rentNeeds = currentNeeds as Needs;
  const { threadId, runId } = request;
  const followUp = request.resume?.[0]?.payload;

  yield { type: EventType.STEP_STARTED, stepName: "read" };

  let reading: Awaited<ReturnType<typeof readChange>>;
  try {
    reading = await readChange({ text, followUp });
  } catch (error) {
    console.error(
      "Chat change reading failed",
      error instanceof Error ? error.name : "error",
    );
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield runError("read_failed");
    return;
  }

  if (reading.status === "failed") {
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield runError("read_failed");
    return;
  }

  if (reading.status === "question" && !followUp) {
    const question = reading.question
      .trim()
      .slice(0, chatLimits.maxQuestionLength);
    if (question) {
      yield { type: EventType.STEP_FINISHED, stepName: "read" };
      yield interruptFinish(threadId, runId, question);
      return;
    }
  }

  const changeRequest =
    reading.status === "read"
      ? reading.request
      : { homeKind: null, changes: [], near: [], other: [] };
  const districts = await listDistricts();
  const applied = applyRequest(
    rentNeeds,
    changeRequest,
    districts,
    adjustConfig().stepShare,
  );
  const understood: NonNullable<ChatState["understood"]> = {
    draft: applied.needs,
    uncovered: [],
    ignored: [],
  };
  const changed = changedNeeds(rentNeeds, applied.needs, districts).length > 0;

  if (!changed) {
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood,
        notes: applied.notes,
        result: { status: "unchanged" },
      } satisfies ChatState,
    };
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield successFinish(threadId, runId);
    return;
  }

  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: { understood, notes: applied.notes } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "read" };

  yield* searchCall(
    {
      threadId,
      runId,
      understood,
      notes: applied.notes,
      needs: applied.needs,
    },
    search,
  );
}

export async function* visitorRun(
  request: ChatRequest,
  text: string,
): AsyncGenerator<ChatEvent> {
  yield {
    type: EventType.RUN_STARTED,
    threadId: request.threadId,
    runId: request.runId,
    protocolVersion,
  };

  const { threadId, runId, forwardedProps, state } = request;
  if (forwardedProps.intent === "show" && state?.needs) {
    yield* searchShared({ threadId, runId, needs: state.needs });
    return;
  }
  if (forwardedProps.intent === "change" && state?.needs) {
    yield* changeRun(request, text, state.needs, searchShared);
    return;
  }

  yield* describeRun(request, text, searchShared);
}
