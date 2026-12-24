import { WaitNotice } from "@/components/notice";
import { detailRows, formatMoney } from "./fact-rows";
import { SourceLink } from "./listing-facts";
import type { Listing } from "./schema";

function summary({ facts }: Listing): string {
  const [, area, bedrooms] = detailRows(facts);
  return [
    facts.district,
    facts.rent && formatMoney(facts.rent),
    area?.value,
    facts.bedrooms === 0 ? bedrooms?.value : `${bedrooms?.value} dorm.`,
  ].join(" · ");
}

export function DuplicateQuestion({ saved }: { saved: Listing }) {
  return (
    <WaitNotice className="space-y-2">
      <p role="status">¿Es el mismo que ya guardaste?</p>
      <p>{summary(saved)}</p>
      {saved.source.url && <SourceLink url={saved.source.url} />}
      <p className="text-sm">
        Si los unes, queda uno solo y se completa lo que falte.
      </p>
    </WaitNotice>
  );
}
