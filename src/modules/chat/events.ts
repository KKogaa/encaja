import {
  EventType,
  type RunErrorEvent,
  type RunFinishedEvent,
  type RunStartedEvent,
  type StateSnapshotEvent,
  type StepFinishedEvent,
  type StepStartedEvent,
  type ToolCallArgsEvent,
  type ToolCallEndEvent,
  type ToolCallResultEvent,
  type ToolCallStartEvent,
} from "@ag-ui/core";

export type ChatEvent =
  | RunStartedEvent
  | StepStartedEvent
  | StepFinishedEvent
  | StateSnapshotEvent
  | ToolCallStartEvent
  | ToolCallArgsEvent
  | ToolCallEndEvent
  | ToolCallResultEvent
  | RunFinishedEvent
  | RunErrorEvent;

const knownTypes = new Set<string>([
  EventType.RUN_STARTED,
  EventType.STEP_STARTED,
  EventType.STEP_FINISHED,
  EventType.STATE_SNAPSHOT,
  EventType.RUN_FINISHED,
  EventType.RUN_ERROR,
]);

export function encodeEvent(event: ChatEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export const keepAliveComment = ": keep-alive\n\n";

function parseBlock(block: string): ChatEvent | undefined {
  const dataLines = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => (line.startsWith("data: ") ? line.slice(6) : line.slice(5)));
  if (dataLines.length === 0) return undefined;
  const parsed: unknown = JSON.parse(dataLines.join("\n"));
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const type = (parsed as { type?: unknown }).type;
  if (typeof type !== "string" || !knownTypes.has(type)) return undefined;
  return parsed as ChatEvent;
}

function splitFrames(buffer: string): { frames: string[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const parts = normalized.split("\n\n");
  const rest = parts.pop() ?? "";
  return { frames: parts, rest };
}

async function* readChunks(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  try {
    const next = async (): Promise<ReadableStreamReadResult<Uint8Array>> =>
      reader.read();
    for (let result = await next(); !result.done; result = await next()) {
      yield decoder.decode(result.value, { stream: true });
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally {
    reader.releaseLock();
  }
}

function parseFrames(frames: string[]): ChatEvent[] {
  return frames.flatMap((frame) => {
    const event = parseBlock(frame);
    return event ? [event] : [];
  });
}

export async function* readEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatEvent> {
  let buffer = "";
  for await (const chunk of readChunks(body)) {
    buffer += chunk;
    const { frames, rest } = splitFrames(buffer);
    buffer = rest;
    yield* parseFrames(frames);
  }
  const finalEvent = parseBlock(
    buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
  );
  if (finalEvent) yield finalEvent;
}
