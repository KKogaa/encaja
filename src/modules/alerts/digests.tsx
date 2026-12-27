import type { ReactNode } from "react";
import { Hint } from "@/components/field";
import { disclosureClass } from "@/components/link";
import { formatDay } from "@/modules/purchases/labels";
import { MatchItem } from "@/modules/shortlist/match-item";
import { SaleMatchItem } from "@/modules/shortlist/sale-match-item";
import { RateNote } from "@/modules/shortlist/rate-note";
import { maxMatches } from "@/modules/shortlist/schema";
import { hiddenHomes } from "./labels";
import type { Digest } from "./schema";

function Homes({
  digest,
  from,
  to,
}: {
  digest: Digest;
  from: number;
  to?: number;
}) {
  const items =
    digest.operation === "buy"
      ? digest.matches
          .slice(from, to)
          .map((match, index) => (
            <SaleMatchItem
              key={match.listing.id}
              match={match}
              number={from + index + 1}
            />
          ))
      : digest.matches
          .slice(from, to)
          .map((match, index) => (
            <MatchItem
              key={match.listing.id}
              match={match}
              currency={digest.currency}
              explaining={false}
              question={null}
              number={from + index + 1}
            />
          ));
  return <ol className="space-y-2.5 md:space-y-3">{items}</ol>;
}

function DateHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[1.0625rem]">{children}</h2>;
}

function DigestHomes({ digest }: { digest: Digest }) {
  const { matches, hidden, rate } = digest;
  const rest = matches.length - maxMatches;
  return (
    <>
      {matches.length > 0 && <Homes digest={digest} from={0} to={maxMatches} />}
      {rest > 0 && (
        <details>
          <summary className={disclosureClass}>Ver {rest} más</summary>
          <Homes digest={digest} from={maxMatches} />
        </details>
      )}
      {hidden > 0 && <Hint>{hiddenHomes(hidden)}</Hint>}
      <RateNote rate={rate} />
    </>
  );
}

export function Digests({ digests }: { digests: Digest[] }) {
  const [latest, ...earlier] = digests;
  if (!latest) return <p>Aún no has recibido alertas.</p>;
  return (
    <>
      <section className="space-y-2.5 md:space-y-3">
        <DateHeading>Alerta del {formatDay(latest.createdAt)}</DateHeading>
        <DigestHomes digest={latest} />
      </section>
      {earlier.length > 0 && (
        <details>
          <summary className={disclosureClass}>Alertas anteriores</summary>
          {earlier.map((digest) => (
            <section key={digest.id} className="space-y-2.5 py-3 md:space-y-3">
              <DateHeading>{formatDay(digest.createdAt)}</DateHeading>
              <DigestHomes digest={digest} />
            </section>
          ))}
        </details>
      )}
    </>
  );
}
