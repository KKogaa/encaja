import { isPurchase, type SearchNeeds } from "@/modules/needs/schema";
import { saleNeedKeySchema } from "@/modules/shortlist/sale-schema";
import { needKeySchema } from "@/modules/shortlist/schema";

export function needsGap(needs: SearchNeeds): string | undefined {
  const stated = isPurchase(needs)
    ? saleNeedKeySchema.options.map((need) => needs[need])
    : needKeySchema.options.map((need) => needs[need]);
  return stated.some((need) => need?.priority === "must")
    ? undefined
    : "Marca algo como obligatorio para recibir alertas.";
}
