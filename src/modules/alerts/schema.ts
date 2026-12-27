import { z } from "zod";
import type { SaleMatch } from "@/modules/shortlist/sale-schema";
import type { Match, ShortlistResult } from "@/modules/shortlist/schema";
import type { Currency } from "@/modules/needs/schema";

export const alertLimitSchema = z.literal([1, 2, 3, 5, 10]);
export type AlertLimit = z.infer<typeof alertLimitSchema>;
export const defaultAlertLimit: AlertLimit = 3;

type DigestSummary = {
  id: string;
  createdAt: Date;
  hidden: number;
  notLoaded: number;
  rate: ShortlistResult["rate"];
};

export type RentDigest = DigestSummary & {
  operation: "rent";
  currency: Currency;
  matches: Match[];
};

export type SaleDigest = DigestSummary & {
  operation: "buy";
  matches: SaleMatch[];
};

export type Digest = RentDigest | SaleDigest;

export type AlertPause = "alert_limit" | "no_credits";

export type OwnAlerts = {
  limit: AlertLimit | undefined;
  pause: AlertPause | undefined;
  balance: number;
  spent: number;
  salesUnavailable: boolean;
  digests: Digest[];
};

export type AlertOutcome =
  "sent" | "already_sent" | "no_match" | AlertPause | "busy" | "failed";

export type AlertRun =
  | { status: "checked"; outcomes: AlertOutcome[] }
  | { status: "homes_unavailable" };
