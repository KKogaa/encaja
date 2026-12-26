import "server-only";
import { randomUUID } from "node:crypto";
import { EventType } from "@ag-ui/core";
import { listDistricts } from "@/modules/districts/data";
import { readDescription } from "@/modules/needs/read-description";
import type { ReadNeeds } from "@/modules/needs/reading";
import type { Needs } from "@/modules/needs/schema";
import { selectShared } from "@/modules/shortlist/select-shared";
import { chatLimits } from "./config";
import { protocolVersion, type ChatRequest, type ChatState } from "./contract";
import type { ChatEvent } from "./events";
import { missingNeeds, questionFor } from "./missing-needs";

function understoodFrom(
  reading: ReadNeeds,
): NonNullable<ChatState["understood"]> {
  return {
    draft: reading.draft,
    uncovered: reading.uncovered,
    ignored: reading.ignored,
  };
}

function runError(code: "read_failed" | "search_failed"): ChatEvent {
  return {
    type: EventType.RUN_ERROR,
    message: "The run failed",
    code,
  };
}

export async function* visitorRun(
  request: ChatRequest,
  text: string,
): AsyncGenerator<ChatEvent> {
  const { threadId, runId } = request;
  const followUp = request.resume?.[0]?.payload;

  yield {
    type: EventType.RUN_STARTED,
    threadId,
    runId,
    protocolVersion,
  };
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
      yield {
        type: EventType.RUN_FINISHED,
        threadId,
        runId,
        outcome: {
          type: "interrupt",
          interrupts: [
            {
              id: randomUUID(),
              reason: "input_required",
              message: question,
            },
          ],
        },
      };
      return;
    }
  }

  yield { type: EventType.STEP_STARTED, stepName: "search" };

  if (missing.length > 0) {
    yield {
      type: EventType.STATE_SNAPSHOT,
      snapshot: {
        understood,
        result: { status: "incomplete", missing },
      } satisfies ChatState,
    };
    yield { type: EventType.STEP_FINISHED, stepName: "search" };
    yield {
      type: EventType.RUN_FINISHED,
      threadId,
      runId,
      outcome: { type: "success" },
    };
    return;
  }

  const needs = understood.draft as Needs;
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
      understood,
      result: {
        status: "selection",
        needs,
        homes: selection.homes,
        leftOut: selection.leftOut,
        extractoUnavailable: selection.extractoUnavailable,
        rate: selection.rate,
      },
    } satisfies ChatState,
  };
  yield { type: EventType.STEP_FINISHED, stepName: "search" };
  yield {
    type: EventType.RUN_FINISHED,
    threadId,
    runId,
    outcome: { type: "success" },
  };
}
