import "server-only";
import { randomUUID } from "node:crypto";
import { EventType } from "@ag-ui/core";
import { searchToolName } from "@/modules/needs/search-tools";
import type { ChatState } from "./contract";
import type { ChatEvent } from "./events";
import type { Found, Search } from "./visitor-run";

/** Runs the search the model called, between the events of that call. */
export async function* searchCall(
  found: Found,
  search: Search,
): AsyncGenerator<ChatEvent> {
  const toolCallId = randomUUID();
  yield {
    type: EventType.TOOL_CALL_START,
    toolCallId,
    toolCallName: searchToolName,
  };
  yield {
    type: EventType.TOOL_CALL_ARGS,
    toolCallId,
    delta: JSON.stringify(found.needs),
  };
  yield { type: EventType.TOOL_CALL_END, toolCallId };

  let status = "failed";
  for await (const event of search(found)) {
    if (event.type === EventType.STATE_SNAPSHOT)
      status = (event.snapshot as ChatState).result?.status ?? status;
    if (event.type === EventType.STEP_FINISHED)
      yield {
        type: EventType.TOOL_CALL_RESULT,
        messageId: randomUUID(),
        toolCallId,
        role: "tool",
        content: JSON.stringify({ status }),
      };
    yield event;
  }
}
