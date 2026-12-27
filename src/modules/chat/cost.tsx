import { Hint } from "@/components/field";
import { ButtonLink } from "@/components/button";
import { balanceText, costText, priced } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { creditsPath } from "@/modules/purchases/schema";
import { paidUse } from "@/modules/shortlist/offer";
import { adjustingCost } from "@/modules/shortlist/shortlist";
import type { ChatCredits } from "./contract";

export const nothingPaid = "Si nada encaja, no pagas.";

const showOptions = "Ver mis opciones";

export function showsPrice(credits: ChatCredits): boolean {
  return credits.freeRefinements === 0;
}

export function lacksCredit(credits: ChatCredits): boolean {
  return showsPrice(credits) && credits.balance < resultPrice;
}

export function showOptionsLabel(credits: ChatCredits | undefined): string {
  return credits && showsPrice(credits) ? priced(showOptions) : showOptions;
}

export function costLine(credits: ChatCredits, firstList: boolean): string {
  if (!showsPrice(credits) || lacksCredit(credits))
    return adjustingCost(credits);
  const cost = firstList ? paidUse(credits) : adjustingCost(credits);
  return `${cost} ${nothingPaid}`;
}

export function compactCostLine(credits: ChatCredits): string {
  if (credits.freeRefinements > 0)
    return `${credits.freeRefinements === 1 ? "1 ajuste" : `${credits.freeRefinements} ajustes`} gratis.`;
  return costLine(credits, false);
}

export function firstListCost(credits: ChatCredits): string {
  if (!showsPrice(credits) || lacksCredit(credits))
    return adjustingCost(credits);
  const cost = costText("Una lista cuesta", credits.refinementsPerCredit);
  return `${cost} ${balanceText(credits.balance)} ${nothingPaid}`;
}

export function CostHint({
  id,
  credits,
  firstList = false,
}: {
  id?: string;
  credits: ChatCredits;
  firstList?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <Hint id={id}>{costLine(credits, firstList)}</Hint>
      {lacksCredit(credits) && credits.priceFrom !== undefined && (
        <ButtonLink
          href={creditsPath()}
          kind="quiet"
          size="small"
          compact
          className="-ml-3"
        >
          Comprar créditos
        </ButtonLink>
      )}
    </div>
  );
}
