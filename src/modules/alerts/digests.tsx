import type { ReactNode } from "react";
import { Hint } from "@/components/field";
import { buttonClass } from "@/components/button";
import { Card } from "@/components/card";
import { Icon } from "@/components/icon";
import { formatDay } from "@/modules/purchases/labels";
import { homeGrid } from "@/modules/shortlist/home-card";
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
  return <ol className={homeGrid}>{items}</ol>;
}

function DateHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[1.0625rem]">{children}</h2>;
}

function Disclosure({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="group/more">
      <summary
        className={buttonClass({
          kind: "quiet",
          size: "small",
          className:
            "list-none group-open/more:mb-3 group-open/more:[&_svg]:rotate-180 [&::-webkit-details-marker]:hidden",
        })}
      >
        {label}
        <Icon name="chevron-down" />
      </summary>
      {children}
    </details>
  );
}

function DigestHomes({ digest }: { digest: Digest }) {
  const { matches, hidden, rate } = digest;
  const rest = matches.length - maxMatches;
  return (
    <>
      {matches.length > 0 && <Homes digest={digest} from={0} to={maxMatches} />}
      {rest > 0 && (
        <Disclosure label={`Ver ${rest} más`}>
          <Homes digest={digest} from={maxMatches} />
        </Disclosure>
      )}
      {hidden > 0 && <Hint>{hiddenHomes(hidden)}</Hint>}
      <RateNote rate={rate} />
    </>
  );
}

export function Digests({ digests }: { digests: Digest[] }) {
  const [latest, ...earlier] = digests;
  if (!latest)
    return (
      <Card>
        <p>Aún no has recibido alertas.</p>
      </Card>
    );
  return (
    <>
      {/* First on the page, the heading sits on the title band. */}
      <section className="space-y-2.5 md:space-y-3 first:[&>h2]:pb-4 first:[&>h2]:text-on-band">
        <DateHeading>Alerta del {formatDay(latest.createdAt)}</DateHeading>
        <DigestHomes digest={latest} />
      </section>
      {earlier.length > 0 && (
        <Disclosure label="Alertas anteriores">
          {earlier.map((digest) => (
            <section key={digest.id} className="space-y-2.5 py-3 md:space-y-3">
              <DateHeading>{formatDay(digest.createdAt)}</DateHeading>
              <DigestHomes digest={digest} />
            </section>
          ))}
        </Disclosure>
      )}
    </>
  );
}
