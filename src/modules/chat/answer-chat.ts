import "server-only";
import { EventType } from "@ag-ui/core";
import { readingConfig } from "@/server/ai/reading-config";
import { takeTurn, visitorKey } from "@/server/rate-limit";
import { chatConfig } from "./config";
import {
  chatRequestSchema,
  hasMatchingContract,
  lastUserText,
  type ChatErrorCode,
  type ChatRequest,
} from "./contract";
import { encodeEvent, keepAliveComment } from "./events";
import { visitorRun } from "./visitor-run";

function jsonError(
  status: number,
  code: ChatErrorCode,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify({ code }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function isJsonRequest(request: Request): boolean {
  const header = request.headers.get("content-type") ?? "";
  const mediaType = header.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

async function readBoundedText(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (
      let result = await reader.read();
      !result.done;
      result = await reader.read()
    ) {
      total += result.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false };
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

function openStream(
  request: ChatRequest,
  text: string,
  keepAliveMs: number,
  signal: AbortSignal,
): Response {
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const stopTimer = () => {
    if (timer) clearInterval(timer);
    timer = undefined;
  };

  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      closed = true;
      stopTimer();
    },
    async start(controller) {
      const send = (raw: string) => {
        if (closed || signal.aborted || controller.desiredSize === null) return;
        try {
          controller.enqueue(encoder.encode(raw));
        } catch (error) {
          if (error instanceof TypeError) {
            closed = true;
            stopTimer();
            return;
          }
          throw error;
        }
      };
      timer = setInterval(() => send(keepAliveComment), keepAliveMs);
      let sawError = false;
      try {
        for await (const event of visitorRun(request, text)) {
          if (event.type === EventType.RUN_ERROR) sawError = true;
          send(encodeEvent(event));
        }
      } catch (error) {
        console.error(
          "Chat stream failed",
          error instanceof Error ? error.name : "error",
        );
        if (!sawError) {
          send(
            encodeEvent({
              type: EventType.RUN_ERROR,
              message: "The run failed",
              code: "search_failed",
            }),
          );
        }
      } finally {
        stopTimer();
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function answerChat(request: Request): Promise<Response> {
  if (!isJsonRequest(request)) return jsonError(415, "unsupported_media_type");

  const config = chatConfig();
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > config.maxBodyBytes)
    return jsonError(413, "too_large");

  if (!request.body) return jsonError(400, "invalid_request");
  const read = await readBoundedText(request.body, config.maxBodyBytes);
  if (!read.ok) return jsonError(413, "too_large");

  let parsed: unknown;
  try {
    parsed = JSON.parse(read.text);
  } catch {
    return jsonError(400, "invalid_request");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    return jsonError(400, "invalid_request");

  if (!hasMatchingContract(parsed)) return jsonError(409, "reload");

  const { maxTextLength } = readingConfig();
  const validated = chatRequestSchema(
    maxTextLength,
    config.maxMessages,
    config.maxIdLength,
  ).safeParse(parsed);
  if (!validated.success) return jsonError(400, "invalid_request");

  if (
    validated.data.forwardedProps.intent === "change" &&
    !validated.data.state?.needs
  )
    return jsonError(400, "invalid_request");

  const text = lastUserText(validated.data.messages, maxTextLength);
  if (!text) return jsonError(400, "invalid_request");

  const who = visitorKey(request.headers);
  let turn: Awaited<ReturnType<typeof takeTurn>>;
  try {
    turn = await takeTurn([
      {
        scope: "chat:min",
        who,
        max: config.perMinute,
        seconds: config.minuteSeconds,
      },
      {
        scope: "chat:day",
        who,
        max: config.perDay,
        seconds: config.daySeconds,
      },
      { scope: "chat:all", max: config.allPerDay, seconds: config.daySeconds },
    ]);
  } catch (error) {
    console.error(
      "Chat limit failed",
      error instanceof Error ? error.name : "error",
    );
    return jsonError(503, "failed");
  }

  if (!turn.ok) {
    return jsonError(429, "limited", {
      "Retry-After": String(turn.retryAfterSeconds),
    });
  }

  return openStream(validated.data, text, config.keepAliveMs, request.signal);
}
