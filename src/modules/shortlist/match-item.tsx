import { Hint } from "@/components/field";
import { disclosureClass } from "@/components/link";
import { waitClass } from "@/components/notice";
import { Tile } from "@/components/tile";
import type { ReactNode } from "react";
import { formatMoney, type FactRow } from "@/modules/listings/fact-rows";
import { ListingFacts, SourceLink } from "@/modules/listings/listing-facts";
import type { Currency } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { matchConfig } from "./match-config";
import { matchRows, otherRows } from "./match-rows";
import type { RankReason } from "./rank-reason";
import type { Claim, Match, MonthlyCost } from "./schema";

const unconfirmedAfterMs =
  matchConfig.unconfirmedAfterDays * 24 * 60 * 60 * 1000;
const hiddenWhenOpen = "group-has-[details[data-why][open]]:hidden";
const diamond =
  "relative pl-5.5 before:absolute before:top-[0.42em] before:left-0.75 before:size-2.25 before:rotate-45";

const claimLooks = {
  unknown: {
    box: `${waitClass} self-start`,
    mark: "before:bg-current",
  },
  tradeoff: { box: "", mark: "before:border-2 before:border-danger" },
  reason: { box: "", mark: "before:bg-primary" },
};

function Claims({
  kind,
  title,
  claims,
}: {
  kind: keyof typeof claimLooks;
  title: string;
  claims: Claim[];
}) {
  if (claims.length === 0) return null;
  const { box, mark } = claimLooks[kind];
  return (
    <section className={box}>
      <h3 className="mb-0.5">{title}</h3>
      <ul>
        {claims.map(({ need, text }) => (
          <li key={need} className={`${diamond} ${mark}`}>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenReasons({ match, place }: { match: Match; place?: RankReason }) {
  const { unknowns, tradeoffs, reasons } = match.explanation;
  return (
    <div className="mt-1 flex flex-col gap-2">
      {place && (
        <p className={place.waits ? `${waitClass} self-start` : "font-bold"}>
          {place.text}
        </p>
      )}
      <Claims kind="unknown" title="Por confirmar" claims={unknowns} />
      <Claims
        kind="reason"
        title="Por qué encaja"
        claims={reasons.slice(0, matchConfig.openReasons)}
      />
      <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
    </div>
  );
}

function AllReasons({ match }: { match: Match }) {
  const { unknowns, tradeoffs, reasons } = match.explanation;
  return (
    <div className="grid gap-2.5 md:grid-cols-[1fr_1.15fr_1.7fr] md:gap-4.5">
      <Claims kind="unknown" title="Por confirmar" claims={unknowns} />
      <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
      <Claims kind="reason" title="Por qué encaja" claims={reasons} />
    </div>
  );
}

function MoreReasons({ match }: { match: Match }) {
  return (
    <Claims
      kind="reason"
      title="Más razones"
      claims={match.explanation.reasons.slice(matchConfig.openReasons)}
    />
  );
}

function Details({
  match,
  currency,
  question,
  children,
}: {
  match: Match;
  currency: Currency;
  question: ReactNode;
  children: ReactNode;
}) {
  const { url } = match.listing.source;
  const others = otherRows(match, currency);
  return (
    <details data-why>
      <summary className={disclosureClass}>Ver detalles</summary>
      <div className="space-y-2.5 md:space-y-3.5 md:pb-2">
        {children}
        {url && (
          <div>
            <SourceLink url={url} tight />
          </div>
        )}
        <div className="border-t border-line pt-2.5 empty:hidden md:max-w-95">
          {question}
        </div>
        {others.length > 0 && (
          <details className="-mt-2.5 md:max-w-95">
            <summary className={disclosureClass}>Ver más datos</summary>
            <div className="text-[0.9375rem]">
              <ListingFacts rows={others} />
            </div>
          </details>
        )}
      </div>
    </details>
  );
}

function Cost({ cost }: { cost: MonthlyCost }) {
  if (cost.status === "unknown")
    return <dd className="text-[1.3125rem] text-muted italic">sin calcular</dd>;
  const { amount, currency, status } = cost;
  return (
    <dd className="font-display text-[1.75rem] leading-[1.05] font-bold md:text-[2.375rem]">
      {formatMoney({ amount: Math.round(amount), currency })}
      {status === "incomplete" && (
        <>
          {" "}
          <small className="font-sans text-sm font-normal md:block">
            (incompleto)
          </small>
        </>
      )}
    </dd>
  );
}

function Money({ cost, prices }: { cost: MonthlyCost; prices: FactRow[] }) {
  return (
    <dl className="mt-1 mb-1.5 md:mt-0 md:mb-2 md:text-right">
      <div>
        <dt className="text-sm text-muted">Costo al mes</dt>
        <Cost cost={cost} />
      </div>
      {prices.map(({ label, value, missing }) => (
        <div
          key={label}
          className="flex justify-between gap-3 text-[0.9375rem] md:justify-end"
        >
          <dt className="text-muted">{label}</dt>
          <dd className={missing ? "text-muted italic" : "font-semibold"}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function unconfirmedSince(seen: Date | undefined): string | undefined {
  if (!seen || Date.now() - seen.getTime() <= unconfirmedAfterMs) return;
  const day = seen.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    timeZone: "America/Lima",
  });
  return day.replace(/\.$/, "");
}

function SharedBy({ name, lastSeenAt }: { name: string; lastSeenAt?: Date }) {
  const day = unconfirmedSince(lastSeenAt);
  const clip = day
    ? ""
    : "truncate group-has-[details[data-why][open]]:whitespace-normal md:whitespace-normal";
  return (
    <Hint className={clip}>
      Compartido por {name}
      {day && (
        <>
          {"\u00a0· "}
          <span className="whitespace-nowrap">
            Visto por última vez el {day}
          </span>
        </>
      )}
    </Hint>
  );
}

function HomeTile({ id, number }: { id: string; number?: number }) {
  return (
    <div className="absolute top-0 left-0 size-22 overflow-hidden rounded-br-card md:h-full md:w-38 md:rounded-br-none md:group-has-[details[data-why][open]]:h-38 md:group-has-[details[data-why][open]]:rounded-br-card">
      <Tile id={id} className="size-full" />
      {number !== undefined && (
        <span className="absolute top-0 left-0 flex size-7 items-center justify-center rounded-br-control bg-card font-display text-lg font-bold md:size-9.5 md:text-[1.4375rem]">
          {number}
        </span>
      )}
    </div>
  );
}

function MainReason({
  text,
  explaining,
}: {
  text: string;
  explaining: boolean;
}) {
  return (
    <p aria-busy={explaining} className={`relative ${hiddenWhenOpen}`}>
      <span className={explaining ? "invisible" : undefined}>{text}</span>
      {explaining && <span className="absolute top-0 left-0">…</span>}
    </p>
  );
}

function ReasonsSummary({
  explanation: { unknowns, reasons },
  explaining,
}: {
  explanation: Match["explanation"];
  explaining: boolean;
}) {
  const toConfirm = unknowns
    .filter(({ priority }) => priority === "must")
    .map(({ need }) => needLabels[need]);
  const [mainReason] = reasons;
  return (
    <>
      {toConfirm.length > 0 && (
        <p className={`${waitClass} mt-1 mb-1.5 md:w-fit ${hiddenWhenOpen}`}>
          Por confirmar: {toConfirm.join(", ")}
        </p>
      )}
      {mainReason && (
        <MainReason text={mainReason.text} explaining={explaining} />
      )}
    </>
  );
}

export function MatchItem({
  match,
  currency,
  explaining,
  question,
  moved,
  number,
  openReasons = false,
  place,
}: {
  match: Match;
  currency: Currency;
  explaining: boolean;
  question: ReactNode;
  moved?: string;
  number?: number;
  openReasons?: boolean;
  place?: RankReason;
}) {
  const { listing, cost, explanation } = match;
  const [, ...prices] = matchRows(match, currency);
  return (
    <li className={`group ${number === undefined ? "py-1.5" : ""}`}>
      <div className="relative overflow-hidden rounded-card bg-card md:min-h-38 md:pb-2 md:pl-38">
        <HomeTile id={listing.id ?? ""} number={number} />
        <div className="min-h-22 pt-2 pr-4 pl-25.5 md:grid md:min-h-0 md:grid-cols-[minmax(0,1fr)_16.25rem] md:gap-x-4 md:pt-4 md:pr-5.5 md:pl-5.5">
          <div>
            <h2 className="text-[1.3125rem] leading-[1.1] md:text-[1.625rem]">
              {listing.facts.district ?? "Distrito no indicado"}
            </h2>
            {listing.sharedBy !== undefined && (
              <SharedBy
                name={listing.sharedBy}
                lastSeenAt={listing.lastSeenAt}
              />
            )}
            {moved && <p className="text-sm font-semibold">{moved}</p>}
          </div>
          <Money cost={cost} prices={prices} />
        </div>
        <div className="px-4 md:pr-4 md:pl-5.5">
          {openReasons ? (
            <OpenReasons match={match} place={place} />
          ) : (
            <ReasonsSummary explanation={explanation} explaining={explaining} />
          )}
          <Details match={match} currency={currency} question={question}>
            {openReasons ? (
              <MoreReasons match={match} />
            ) : (
              <AllReasons match={match} />
            )}
          </Details>
        </div>
      </div>
    </li>
  );
}
