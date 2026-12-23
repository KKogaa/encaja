import type { ReactNode } from "react";
import { ListingFacts, SourceLink } from "@/modules/listings/listing-facts";
import type { Currency } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { matchRows, otherRows } from "./match-rows";
import type { Claim, Match } from "./schema";

function Claims({ title, claims }: { title: string; claims: Claim[] }) {
  if (claims.length === 0) return null;
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">{title}</h3>
      <ul className="list-disc pl-5">
        {claims.map(({ need, text }) => (
          <li key={need}>{text}</li>
        ))}
      </ul>
    </section>
  );
}

function WhyItFits({
  match,
  currency,
  question,
}: {
  match: Match;
  currency: Currency;
  question: ReactNode;
}) {
  const { unknowns, tradeoffs, reasons } = match.explanation;
  const { url } = match.listing.source;
  const others = otherRows(match, currency);
  return (
    <details>
      <summary className="cursor-pointer py-2 underline">Ver detalles</summary>
      <div className="space-y-4 pt-2">
        <Claims title="Por confirmar" claims={unknowns} />
        <Claims title="Lo que cedes" claims={tradeoffs} />
        <Claims title="Por qué encaja" claims={reasons} />
        {url && <SourceLink url={url} />}
        {question}
        {others.length > 0 && (
          <details>
            <summary className="cursor-pointer py-2">Ver más datos</summary>
            <ListingFacts rows={others} />
          </details>
        )}
      </div>
    </details>
  );
}

export function MatchItem({
  match,
  currency,
  explaining,
  question,
  moved,
}: {
  match: Match;
  currency: Currency;
  explaining: boolean;
  question: ReactNode;
  moved?: string;
}) {
  const { listing, explanation } = match;
  const toConfirm = explanation.unknowns
    .filter(({ priority }) => priority === "must")
    .map(({ need }) => needLabels[need]);
  const [mainReason] = explanation.reasons;
  return (
    <li className="group space-y-1 py-4">
      <h2 className="font-semibold">
        {listing.facts.district ?? "Distrito no indicado"}
      </h2>
      {listing.sharedBy && (
        <p className="text-sm">Compartido por {listing.sharedBy}</p>
      )}
      {moved && <p className="text-sm font-semibold">{moved}</p>}
      {toConfirm.length > 0 && (
        <p className="group-has-[>details[open]]:hidden">
          Por confirmar: {toConfirm.join(", ")}
        </p>
      )}
      <ListingFacts rows={matchRows(match, currency)} />
      {mainReason && (
        <p aria-busy={explaining} className="group-has-[>details[open]]:hidden">
          {explaining ? "…" : mainReason.text}
        </p>
      )}
      <WhyItFits match={match} currency={currency} question={question} />
    </li>
  );
}
