import { z } from "zod";
import { exchangeRateSchema } from "@/modules/exchange-rate/schema";
import {
  draftNeedsSchema,
  needsSchema,
  operationSchema,
  purchaseNeedsSchema,
  searchNeedsSchema,
} from "@/modules/needs/schema";
import { saleShortlistSchema } from "@/modules/shortlist/sale-schema";
import {
  alternativesSchema,
  leftOutSchema,
  sharedHomeSchema,
  shortlistSchema,
} from "@/modules/shortlist/schema";

export const chatPath = "/api/chat";
export const chatContract = 10;
export const protocolVersion = "1.0";

export const chatIntentSchema = z.enum([
  "describe",
  "change",
  "show",
  "restore",
]);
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
    messages: z.array(messageSchema).max(maxMessages),
    resume: resumeSchema(maxTextLength, maxIdLength).optional(),
    state: z
      .object({
        needs: searchNeedsSchema.optional(),
      })
      .optional(),
    forwardedProps: z.object({
      contract: z.literal(chatContract),
      intent: chatIntentSchema.optional(),
      account: idSchema.optional(),
      operation: operationSchema.optional(),
      pay: z.boolean().optional(),
      retry: z.boolean().optional(),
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
  draft: draftNeedsSchema,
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
    homes: z.array(sharedHomeSchema),
    leftOut: leftOutSchema,
    extractoUnavailable: z.boolean(),
    rate: exchangeRateSchema.nullable(),
    alternatives: alternativesSchema.optional(),
  }),
  z.object({
    status: z.literal("sales"),
    needs: purchaseNeedsSchema,
    sales: saleShortlistSchema,
    charge: z.enum(["credit", "refinement"]).optional(),
  }),
  z.object({
    status: z.literal("shortlist"),
    needs: needsSchema,
    shortlist: shortlistSchema,
    charge: z.enum(["credit", "refinement"]).optional(),
  }),
  z.object({
    status: z.literal("nothing"),
    needs: needsSchema,
    shortlist: shortlistSchema,
  }),
  z.object({
    status: z.literal("homes_unavailable"),
    needs: searchNeedsSchema,
  }),
  z.object({
    status: z.literal("refused"),
    needs: searchNeedsSchema,
    reason: z.enum([
      "needs_credit",
      "no_credits",
      "daily_limit",
      "alert_limit",
      "busy",
    ]),
  }),
]);

const chatCreditsSchema = z.object({
  balance: z.int().min(0),
  priceFrom: z.number().optional(),
  freeRefinements: z.int().min(0),
  refinementsPerCredit: z.int().min(0),
});

export const chatStateSchema = z.object({
  understood: understoodSchema.optional(),
  notes: z.array(z.string()).optional(),
  result: chatResultSchema.optional(),
  credits: chatCreditsSchema.optional(),
});

export type UnderstoodState = z.infer<typeof understoodSchema>;
export type ChatResult = z.infer<typeof chatResultSchema>;
export type ChatCredits = z.infer<typeof chatCreditsSchema>;
export type ChatState = z.infer<typeof chatStateSchema>;
export type ChatErrorCode =
  | "unsupported_media_type"
  | "too_large"
  | "invalid_request"
  | "reload"
  | "signed_out"
  | "limited"
  | "failed";
