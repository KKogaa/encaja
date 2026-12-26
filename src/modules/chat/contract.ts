import { z } from "zod";
import { exchangeRateSchema } from "@/modules/exchange-rate/schema";
import { needsSchema } from "@/modules/needs/schema";
import { leftOutSchema, sharedHomeSchema } from "@/modules/shortlist/schema";

export const chatPath = "/api/chat";
export const chatContract = 2;
export const protocolVersion = "1.0";

export const chatIntentSchema = z.enum(["describe", "change"]);
export type ChatIntent = z.infer<typeof chatIntentSchema>;

const messageSchema = z.object({
  role: z.string().min(1),
  content: z.unknown(),
});

function resumeSchema(maxTextLength: number, maxIdLength: number) {
  const idSchema = z.string().min(1).max(maxIdLength);
  return z
    .array(
      z.object({
        interruptId: idSchema,
        status: z.literal("resolved"),
        payload: z.object({
          question: z.string().max(maxTextLength),
          answer: z.string().trim().min(1).max(maxTextLength),
        }),
      }),
    )
    .length(1);
}

export function chatRequestSchema(
  maxTextLength: number,
  maxMessages: number,
  maxIdLength: number,
) {
  const idSchema = z.string().min(1).max(maxIdLength);
  return z.object({
    threadId: idSchema,
    runId: idSchema,
    messages: z.array(messageSchema).min(1).max(maxMessages),
    resume: resumeSchema(maxTextLength, maxIdLength).optional(),
    state: z
      .object({
        needs: needsSchema.optional(),
      })
      .optional(),
    forwardedProps: z.object({
      contract: z.literal(chatContract),
      intent: chatIntentSchema.optional(),
    }),
  });
}

export type ChatRequest = z.infer<ReturnType<typeof chatRequestSchema>>;

export function hasMatchingContract(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null) return false;
  const props = (raw as Record<string, unknown>).forwardedProps;
  if (typeof props !== "object" || props === null) return false;
  return (props as Record<string, unknown>).contract === chatContract;
}

export function lastUserText(
  messages: ChatRequest["messages"],
  maxTextLength: number,
): string | undefined {
  const userMessages = messages.filter(
    (message) => message.role === "user" && typeof message.content === "string",
  );
  const last = userMessages.at(-1);
  if (!last || typeof last.content !== "string") return undefined;
  const trimmed = last.content.trim();
  if (!trimmed || trimmed.length > maxTextLength) return undefined;
  return trimmed;
}

const understoodSchema = z.object({
  draft: needsSchema.partial(),
  uncovered: z.array(z.string()),
  ignored: z.array(z.string()),
});

const missingNeedSchema = z.enum(["budget", "districts"]);

const chatResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("incomplete"),
    missing: z.array(missingNeedSchema).min(1),
  }),
  z.object({
    status: z.literal("unchanged"),
  }),
  z.object({
    status: z.literal("selection"),
    needs: needsSchema,
    homes: z.array(
      sharedHomeSchema.extend({ lastSeenAt: z.coerce.date().optional() }),
    ),
    leftOut: leftOutSchema,
    extractoUnavailable: z.boolean(),
    rate: exchangeRateSchema.nullable(),
  }),
]);

export const chatStateSchema = z.object({
  understood: understoodSchema.optional(),
  notes: z.array(z.string()).optional(),
  result: chatResultSchema.optional(),
});

export type UnderstoodState = z.infer<typeof understoodSchema>;
export type ChatResult = z.infer<typeof chatResultSchema>;
export type ChatState = z.infer<typeof chatStateSchema>;
export type ChatErrorCode =
  | "unsupported_media_type"
  | "too_large"
  | "invalid_request"
  | "reload"
  | "limited"
  | "failed";
