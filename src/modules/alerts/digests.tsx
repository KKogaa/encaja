import type { ReactNode } from "react";
import { Hint } from "@/components/field";
import { disclosureClass } from "@/components/link";
import { formatDay } from "@/modules/purchases/labels";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { MatchItem } from "@/modules/shortlist/match-item";
import { RateNote } from "@/modules/shortlist/rate-note";
import { maxMatches, type Match } from "@/modules/shortlist/schema";
import type { Currency } from "@/modules/needs/schema";
import { hiddenHomes } from "./labels";
import type { Digest } from "./schema";

function Homes({
  matches,
  currency,
  start,
}: {
  matches: Match[];
  currency: Currency;
  start: number;
}) {
  return (
    <ol className="space-y-2.5 md:space-y-3">
      {matches.map((match, index) => (
        <MatchItem
          key={match.listing.id}
          match={match}
          currency={currency}
          explaining={false}
          question={null}
          number={start + index}
        />
      ))}
    </ol>
  );
}

function DateHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[1.0625rem]">{children}</h2>;
}

function DigestHomes({ digest }: { digest: Digest }) {
  const { matches, currency, hidden, notLoaded, rate } = digest;
  const rest = matches.slice(maxMatches);
  return (
    <>
      {matches.length > 0 && (
        <Homes
          matches={matches.slice(0, maxMatches)}
          currency={currency}
          start={1}
        />
      )}
      {rest.length > 0 && (
        <details>
          <summary className={disclosureClass}>Ver {rest.length} más</summary>
          <Homes matches={rest} currency={currency} start={maxMatches + 1} />
        </details>
      )}
      {hidden > 0 && <Hint>{hiddenHomes(hidden)}</Hint>}
      {notLoaded > 0 && <Hint>{homesNotLoaded}</Hint>}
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
