import "server-only";
import { z } from "zod";
import {
  describeRequestSchema,
  type DescribeRequest,
} from "@/modules/needs/reading";
import { askModel } from "@/server/ai/ask-model";
import { readingConfig } from "@/server/ai/reading-config";
import { adjustRequestSchema, type AdjustRequest } from "./adjust-request";
import { adjustInstructions } from "./read-request";

const changeSchema = adjustRequestSchema.extend({
  question: z.string().nullable(),
});

const questionRule =
  "- If the text is ambiguous or contradicts itself, set the unclear fields to null and put one short question in Spanish (Peru) in question. Otherwise question is null. A missing field alone is not a reason to ask.";

const instructions = `${adjustInstructions}\n${questionRule}`;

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
  const answer = await askModel({
    settings,
    instructions,
    message: userMessage(request),
    schema: changeSchema,
  });
  if (!answer) return { status: "failed" };
  const { question, ...change } = answer;
  const cleanQuestion = question?.trim();
  if (cleanQuestion && !request.followUp)
    return { status: "question", question: cleanQuestion };
  return { status: "read", request: change };
}
