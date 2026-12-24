import { Hint } from "@/components/field";
import { summaryClass } from "@/components/link";
import { formatDay } from "@/modules/purchases/labels";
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
    <ol start={start} className="list-decimal divide-y divide-line pl-6">
      {matches.map((match) => (
        <MatchItem
          key={match.listing.id}
          match={match}
          currency={currency}
          explaining={false}
          question={null}
        />
      ))}
    </ol>
  );
}

function DigestHomes({ digest }: { digest: Digest }) {
  const { matches, currency, hidden, rate } = digest;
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
          <summary className={summaryClass}>Ver {rest.length} más</summary>
          <Homes matches={rest} currency={currency} start={maxMatches + 1} />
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
      <section>
        <p className="font-semibold">
          Alerta del {formatDay(latest.createdAt)}
        </p>
        <DigestHomes digest={latest} />
      </section>
      {earlier.length > 0 && (
        <details>
          <summary className={summaryClass}>Alertas anteriores</summary>
          {earlier.map((digest) => (
            <section key={digest.id} className="py-3">
              <p className="font-semibold">{formatDay(digest.createdAt)}</p>
              <DigestHomes digest={digest} />
            </section>
          ))}
        </details>
      )}
    </>
  );
}
