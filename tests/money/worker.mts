import { setTimeout as pause } from "node:timers/promises";
import {
  assistantRefusal,
  deliverResult,
  getBalance,
} from "@/modules/credits/data";
import { applyNotice } from "@/modules/purchases/data";
import { approveRefund } from "@/modules/purchases/refunds";
import type { PaymentProvider } from "@/server/payments/provider";

export type Action = keyof typeof actions;
export type Order = {
  action: Action;
  startAt: number;
  calls: number;
  target: Target;
};
export type Answer = { result: unknown } | { error: string };

type Target = { ownerId: string; purchaseId: string; tag: string };

const payment = {
  providerReference: "invented",
  totalInCentimos: 1000,
  paidInCentimos: 1000,
  currency: "PEN",
};

const provider: PaymentProvider = {
  needsPayerEmail: false,
  startPurchase: async () => ({ checkoutUrl: "", providerReference: "" }),
  confirmNotice: async () => {
    throw new Error("No case confirms a notice");
  },
  refund: async () => {},
};

const spend = (ownerId: string, request: string) =>
  deliverResult(
    ownerId,
    { kind: "comparison", request, pay: true },
    async () => request,
  );

const busyRetries = { times: 20, pauseMs: 25 };

async function openList(
  ownerId: string,
  request: string,
  retriesLeft = busyRetries.times,
): Promise<unknown> {
  const delivery = await deliverResult(
    ownerId,
    { kind: "shortlist", request, pay: true },
    async () => request,
  );
  if (delivery.status !== "busy" || !retriesLeft) return delivery;
  await pause(busyRetries.pauseMs);
  return openList(ownerId, request, retriesLeft - 1);
}

const assistantDailyLimit = 1;

async function openAssistantList(
  ownerId: string,
  request: string,
  retriesLeft = busyRetries.times,
): Promise<unknown> {
  const delivery = await deliverResult(
    ownerId,
    { kind: "assistant_shortlist", request, pay: true },
    async () => request,
    {
      byAssistant: true,
      refusal: (db) => assistantRefusal(db, ownerId, assistantDailyLimit),
      findSaved: async () => undefined,
      save: async () => {},
    },
  );
  if (delivery.status !== "busy" || !retriesLeft) return delivery;
  await pause(busyRetries.pauseMs);
  return openAssistantList(ownerId, request, retriesLeft - 1);
}

const actions = {
  readBalance: ({ ownerId }: Target) => getBalance(ownerId),
  spend: ({ ownerId, tag }: Target, call: number) =>
    spend(ownerId, `${tag}-${call}`),
  repeatRequest: ({ ownerId }: Target) => spend(ownerId, "same"),
  openSameList: ({ ownerId }: Target) => openList(ownerId, "same"),
  openOtherList: ({ ownerId, tag }: Target, call: number) =>
    openList(ownerId, `${tag}-${call}`),
  openAssistantSameList: ({ ownerId }: Target) =>
    openAssistantList(ownerId, "same"),
  openAssistantOtherList: ({ ownerId, tag }: Target, call: number) =>
    openAssistantList(ownerId, `${tag}-${call}`),
  openSiteAndAssistantSameList: ({ ownerId, tag }: Target) =>
    tag === "a"
      ? openList(ownerId, "same")
      : openAssistantList(ownerId, "same"),
  repeatNotice: ({ purchaseId }: Target) =>
    applyNotice({
      noticeId: purchaseId,
      purchaseId,
      status: "paid",
      payment,
    }),
  sendNotice: ({ purchaseId, tag }: Target, call: number) =>
    applyNotice({
      noticeId: `${purchaseId}-${tag}-${call}`,
      purchaseId,
      status: "paid",
      payment,
    }),
  sendRefundNotice: ({ purchaseId, tag }: Target, call: number) =>
    applyNotice({
      noticeId: `${purchaseId}-${tag}-${call}`,
      purchaseId,
      status: "refunded",
    }),
  sendChargebackNotice: ({ purchaseId, tag }: Target, call: number) =>
    applyNotice({
      noticeId: `${purchaseId}-${tag}-${call}`,
      purchaseId,
      status: "charged_back",
    }),
  sendRefundOrChargeback: ({ purchaseId, tag }: Target, call: number) =>
    applyNotice({
      noticeId: `${purchaseId}-${tag}-${call}`,
      purchaseId,
      status: call % 2 ? "refunded" : "charged_back",
    }),
  sendReimbursedNotice: ({ purchaseId, tag }: Target, call: number) =>
    applyNotice({
      noticeId: `${purchaseId}-${tag}-${call}`,
      purchaseId,
      status: "reimbursed",
    }),
  refundOrSpend: ({ ownerId, purchaseId, tag }: Target, call: number) =>
    call % 2
      ? approveRefund(purchaseId, provider)
      : spend(ownerId, `${tag}-${call}`),
};

function toAnswer(settled: PromiseSettledResult<unknown>): Answer {
  return settled.status === "fulfilled"
    ? { result: settled.value }
    : { error: String(settled.reason) };
}

process.on("message", async ({ action, startAt, calls, target }: Order) => {
  await pause(Math.max(0, startAt - Date.now()));
  const settled = await Promise.allSettled(
    Array.from({ length: calls }, (_, call) => actions[action](target, call)),
  );
  process.send?.(settled.map(toAnswer));
});
process.send?.("ready");
