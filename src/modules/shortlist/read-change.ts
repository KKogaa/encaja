import "server-only";
import { z } from "zod";
import {
  describeRequestSchema,
  type DescribeRequest,
} from "@/modules/needs/reading";
import { questionSchema, searchTools } from "@/modules/needs/search-tools";
import { callTool } from "@/server/ai/call-tool";
import { readingConfig } from "@/server/ai/reading-config";
import { adjustRequestSchema, type AdjustRequest } from "./adjust-request";
import { adjustInstructions } from "./read-request";

const changeTools = searchTools(
  adjustRequestSchema,
  z.object({ question: questionSchema }),
);

export type ChangeReading =
  | { status: "read"; request: AdjustRequest }
  | { status: "question"; question: string }
  | { status: "failed" };

function userMessage({ text, followUp }: DescribeRequest): string {
  if (!followUp) return text;
  return `${text}\n\nPregunta: ${followUp.question}\nRespuesta: ${followUp.answer}`;
}

export async function readChange(input: unknown): Promise<ChangeReading> {
  const { maxTextLength, ...settings } = readingConfig();
  const request = describeRequestSchema(maxTextLength).parse(input);
  const { tools, rule } = changeTools(Boolean(request.followUp));
  const call = await callTool({
    settings,
    instructions: `${adjustInstructions}\n${rule}`,
    message: userMessage(request),
    tools,
  });
  if (!call) return { status: "failed" };
  if (call.name === "ask_renter")
    return { status: "question", question: call.args.question.trim() };
  return { status: "read", request: call.args };
}
