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
import {
  applyPurchaseRequest,
  applyRequest,
} from "@/modules/shortlist/apply-request";
import { changedNeeds } from "@/modules/shortlist/compare-shortlists";
import {
  readChange,
  readPurchaseChange,
} from "@/modules/shortlist/read-change";
import { rankSalesFor } from "@/modules/shortlist/own-sales";
import { maxListed } from "@/modules/shortlist/schema";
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
  const { sales, salesUnavailable } = await rankSalesFor(
    needs,
    "free",
    [],
    maxListed,
  );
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
  yield { type: EventType.STEP_STARTED, stepName: "read" };
  const reading = yield* readDescriptionFor(request, text);
  if (!reading) return;
  yield* searchReading(request, reading, search);
}

type Readable = Exclude<
  Awaited<ReturnType<typeof readDescription>>,
  { status: "failed" }
>;

async function* readDescriptionFor(
  request: ChatRequest,
  text: string,
): AsyncGenerator<ChatEvent, Readable | undefined> {
  const followUp = request.resume?.[0]?.payload;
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
  /\b(compra(r(me|te|se|nos|lo|la|los|las)?|ndo|mos)?|compro|(a la|en|de) venta|adquirir(lo|la|los|las)?|adquiero)\b/i;

const nothingToChangeInPurchase =
  "Escribe el nuevo precio total máximo, distrito o lo que quieres cambiar.";

const monthlyBudgetInPurchaseNote =
  "Para comprar usamos un precio total máximo. Dinos el monto total o cambia a Alquilar.";

const emptyPurchaseChange = {
  operation: null,
  budgetPeriod: null,
  changes: [],
  near: [],
  other: [],
};

function samePurchaseNeeds(a: PurchaseNeeds, b: PurchaseNeeds): boolean {
  return (
    a.budget.maxTotal === b.budget.maxTotal &&
    a.budget.currency === b.budget.currency &&
    a.budget.priority === b.budget.priority &&
    a.near?.place === b.near?.place &&
    a.near?.maxMeters === b.near?.maxMeters &&
    a.near?.priority === b.near?.priority &&
    a.districts?.priority === b.districts?.priority &&
    a.districts?.slugs.length === b.districts?.slugs.length &&
    (a.districts?.slugs ?? []).every(
      (slug, index) => slug === b.districts?.slugs[index],
    ) &&
    a.bedrooms?.min === b.bedrooms?.min &&
    a.bedrooms?.priority === b.bedrooms?.priority &&
    a.areaM2?.min === b.areaM2?.min &&
    a.areaM2?.priority === b.areaM2?.priority &&
    a.balcony?.priority === b.balcony?.priority &&
    a.parking?.priority === b.parking?.priority &&
    a.petsAllowed?.priority === b.petsAllowed?.priority
  );
}

function switchesOperation(
  request: ChatRequest,
  text: string,
  current: SearchNeeds,
): boolean {
  const answer = request.resume?.[0]?.payload.answer ?? "";
  return (
    chosenOperation(request, undefined, current) !== operationOf(current) ||
    (!isPurchase(current) && buyingWords.test(`${text} ${answer}`))
  );
}

async function* changePurchaseRun(
  request: ChatRequest,
  text: string,
  current: PurchaseNeeds,
  search: Search,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId } = request;
  const followUp = request.resume?.[0]?.payload;

  yield { type: EventType.STEP_STARTED, stepName: "read" };

  let reading: Awaited<ReturnType<typeof readPurchaseChange>>;
  try {
    reading = await readPurchaseChange({ text, followUp });
  } catch (error) {
    console.error(
      "Chat purchase change reading failed",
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
    reading.status === "read" ? reading.request : emptyPurchaseChange;

  if (changeRequest.operation === "rent") {
    const next = yield* readDescriptionFor(request, text);
    if (!next) return;
    yield* searchReading(request, next, search);
    return;
  }

  const mismatched = isMismatched(
    "buy",
    changeRequest.budgetPeriod ?? undefined,
  );
  const statedBudget = changeRequest.changes.find(
    (change) => change.need === "budget" && change.value !== null,
  );
  if (!followUp && mismatched && statedBudget && statedBudget.value !== null) {
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield interruptFinish(
      threadId,
      runId,
      mismatchQuestion("buy", changeRequest.operation === "buy", {
        maxMonthly: statedBudget.value,
        currency: statedBudget.currency ?? current.budget.currency,
        priority: statedBudget.priority ?? current.budget.priority,
      }),
    );
    return;
  }

  const filtered = mismatched
    ? {
        ...changeRequest,
        changes: changeRequest.changes.filter(
          (change) => change.need !== "budget",
        ),
      }
    : changeRequest;
  const districts = await listDistricts();
  const applied = applyPurchaseRequest(
    current,
    filtered,
    districts,
    adjustConfig().stepShare,
  );
  const notes =
    mismatched && changeRequest.changes.some((c) => c.need === "budget")
      ? [monthlyBudgetInPurchaseNote, ...applied.notes]
      : applied.notes;
  const understood: Understood = {
    draft: applied.needs,
    uncovered: [],
    ignored: [],
  };
  const changed = !samePurchaseNeeds(current, applied.needs);

  if (!changed) {
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood,
        notes: notes.length > 0 ? notes : [nothingToChangeInPurchase],
        result: { status: "unchanged" },
      } satisfies ChatState,
    };
    yield { type: EventType.STEP_FINISHED, stepName: "read" };
    yield successFinish(threadId, runId);
    return;
  }

  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: { understood, notes } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "read" };

  yield* searchCall(
    { threadId, runId, understood, notes, needs: applied.needs },
    search,
  );
}

export async function* changeRun(
  request: ChatRequest,
  text: string,
  currentNeeds: SearchNeeds,
  search: Search,
): AsyncGenerator<ChatEvent> {
  if (switchesOperation(request, text, currentNeeds)) {
    yield { type: EventType.STEP_STARTED, stepName: "read" };
    const reading = yield* readDescriptionFor(request, text);
    if (!reading) return;
    yield* searchReading(request, reading, search, currentNeeds);
    return;
  }
  if (isPurchase(currentNeeds)) {
    yield* changePurchaseRun(request, text, currentNeeds, search);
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
