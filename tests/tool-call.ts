import type { callTool, Tool } from "@/server/ai/call-tool";

type Request = Parameters<typeof callTool<Record<string, Tool>>>[0];

/** Stands in for `callTool`: a question is a call to ask_renter when the model may ask. */
export function callsWith(answer: object | null) {
  return async ({ tools }: Pick<Request, "tools">) => {
    if (!answer) return undefined;
    const { question, ...args } = answer as { question?: string | null };
    return question && "ask_renter" in tools
      ? { name: "ask_renter", args: answer }
      : { name: "search_homes", args };
  };
}
