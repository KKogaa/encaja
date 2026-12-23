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
    <div className="space-y-2 rounded border border-current/30 p-3">
      <p role="status" className="font-semibold">
        ¿Es el mismo que ya guardaste?
      </p>
      <p>{summary(saved)}</p>
      {saved.source.url && <SourceLink url={saved.source.url} />}
      <p className="text-sm">
        Si los unes, queda uno solo y se completa lo que falte.
      </p>
    </div>
  );
}
