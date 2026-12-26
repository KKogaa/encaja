import "server-only";
import { randomUUID } from "node:crypto";
import { EventType } from "@ag-ui/core";
import { listDistricts } from "@/modules/districts/data";
import { readDescription } from "@/modules/needs/read-description";
import type { ReadNeeds } from "@/modules/needs/reading";
import type { Needs } from "@/modules/needs/schema";
import { adjustConfig } from "@/modules/shortlist/adjust-config";
import { applyRequest } from "@/modules/shortlist/apply-request";
import { changedNeeds } from "@/modules/shortlist/compare-shortlists";
import { readChange } from "@/modules/shortlist/read-change";
import { selectShared } from "@/modules/shortlist/select-shared";
import { chatLimits } from "./config";
import { protocolVersion, type ChatRequest, type ChatState } from "./contract";
import type { ChatEvent } from "./events";
import { missingNeeds, questionFor } from "./missing-needs";
import { searchCall } from "./search-call";

function understoodFrom(
  reading: ReadNeeds,
): NonNullable<ChatState["understood"]> {
  return {
    draft: reading.draft,
    uncovered: reading.uncovered,
    ignored: reading.ignored,
  };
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
  understood: NonNullable<ChatState["understood"]>;
  notes?: string[];
  needs: Needs;
};

export type Opened = Omit<Found, "understood"> & Pick<ChatState, "understood">;

export type Search = (found: Found) => AsyncGenerator<ChatEvent>;

async function* searchShared({
  threadId,
  runId,
  understood,
  notes,
  needs,
}: Opened): AsyncGenerator<ChatEvent> {
  yield { type: EventType.STEP_STARTED, stepName: "search" };

  let selection: Awaited<ReturnType<typeof selectShared>>;
  try {
    selection = await selectShared(needs);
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
      result: {
        status: "selection",
        needs,
        homes: selection.homes,
        leftOut: selection.leftOut,
        extractoUnavailable: selection.extractoUnavailable,
        rate: selection.rate,
        ...(selection.alternatives && { alternatives: selection.alternatives }),
      },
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
  const { threadId, runId } = request;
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

  const partial = reading.status === "question" ? reading.partial : reading;
  const understood = understoodFrom(partial);
  const missing = missingNeeds(understood.draft);

  yield {
    type: EventType.STATE_SNAPSHOT,
    snapshot: { understood } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "read" };

  if (!followUp) {
    const districts = missing.includes("districts")
      ? await listDistricts()
      : [];
    const question = questionFor(
      missing,
      districts,
      reading.status === "question" ? reading.question : null,
      chatLimits.maxQuestionLength,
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
    { threadId, runId, understood, needs: understood.draft as Needs },
    search,
  );
}

export async function* changeRun(
  request: ChatRequest,
  text: string,
  currentNeeds: Needs,
  search: Search,
): AsyncGenerator<ChatEvent> {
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
    currentNeeds,
    changeRequest,
    districts,
    adjustConfig().stepShare,
  );
  const understood: NonNullable<ChatState["understood"]> = {
    draft: applied.needs,
    uncovered: [],
    ignored: [],
  };
  const changed =
    changedNeeds(currentNeeds, applied.needs, districts).length > 0;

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
