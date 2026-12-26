import { EventType } from "@ag-ui/core";
import { describe, expect, it } from "vitest";
import {
  encodeEvent,
  keepAliveComment,
  readEvents,
  type ChatEvent,
} from "./events";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
}

async function collect(
  stream: ReadableStream<Uint8Array>,
): Promise<ChatEvent[]> {
  const events: ChatEvent[] = [];
  for await (const event of readEvents(stream)) {
    events.push(event);
  }
  return events;
}

describe("chat events", () => {
  it("encodes and reads back supported events", async () => {
    const started: ChatEvent = {
      type: EventType.RUN_STARTED,
      threadId: "t1",
      runId: "r1",
      protocolVersion: "1.0",
    };
    const finished: ChatEvent = {
      type: EventType.RUN_FINISHED,
      threadId: "t1",
      runId: "r1",
      outcome: { type: "success" },
    };

    const events = await collect(
      streamOf([encodeEvent(started), encodeEvent(finished)]),
    );

    expect(events).toEqual([started, finished]);
  });

  it("handles events split across arbitrary chunks", async () => {
    const raw = encodeEvent({
      type: EventType.STEP_STARTED,
      stepName: "read",
    });
    const middle = Math.floor(raw.length / 2);

    const events = await collect(
      streamOf([raw.slice(0, middle), raw.slice(middle)]),
    );

    expect(events).toEqual([
      { type: EventType.STEP_STARTED, stepName: "read" },
    ]);
  });

  it("handles CRLF line endings, comments, and skips unknown event types", async () => {
    const unknown =
      'data: {"type":"TEXT_MESSAGE_CONTENT","delta":"hi"}\r\n\r\n';
    const known = 'data: {"type":"STEP_FINISHED","stepName":"read"}\r\n\r\n';

    const events = await collect(
      streamOf([keepAliveComment, ": ping\r\n\r\n", unknown, known]),
    );

    expect(events).toEqual([
      { type: EventType.STEP_FINISHED, stepName: "read" },
    ]);
  });

  it("skips the search's tool call and still returns its result", async () => {
    const toolCallId = "call-1";
    const result: ChatEvent = {
      type: EventType.STATE_SNAPSHOT,
      snapshot: { result: { status: "unchanged" } },
    };

    const events = await collect(
      streamOf(
        [
          {
            type: EventType.TOOL_CALL_START as const,
            toolCallId,
            toolCallName: "search_homes",
          },
          { type: EventType.TOOL_CALL_ARGS as const, toolCallId, delta: "{}" },
          { type: EventType.TOOL_CALL_END as const, toolCallId },
          result,
          {
            type: EventType.TOOL_CALL_RESULT as const,
            messageId: "message-1",
            toolCallId,
            role: "tool" as const,
            content: "{}",
          },
        ].map((event) => encodeEvent(event)),
      ),
    );

    expect(events).toEqual([result]);
  });

  it("returns what arrived if a stream ends without RUN_FINISHED or RUN_ERROR", async () => {
    const events = await collect(
      streamOf([
        encodeEvent({
          type: EventType.RUN_STARTED,
          threadId: "t1",
          runId: "r1",
          protocolVersion: "1.0",
        }),
      ]),
    );

    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe(EventType.RUN_STARTED);
  });
});
