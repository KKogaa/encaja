import { Hint } from "@/components/field";
import { disclosureClass } from "@/components/link";
import { waitClass } from "@/components/notice";
import { Tile, type TileLaid } from "@/components/tile";
import type { ReactNode } from "react";
import {
  formatMoney,
  tenantConditionText,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { homeTitle, isRoom } from "@/modules/listings/home-kind";
import { ListingFacts, SourceLink } from "@/modules/listings/listing-facts";
import type { Currency, Needs } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { matchConfig } from "./match-config";
import { matchRows, otherRows } from "./match-rows";
import { PhotoGrid, TilePhoto } from "./photo-gallery";
import type { Gallery } from "./photo-viewer";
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

type DisplayedClaim = { key: string; text: ReactNode };

export function Claims({
  kind,
  title,
  claims,
}: {
  kind: keyof typeof claimLooks;
  title: string;
  claims: (Claim | DisplayedClaim)[];
}) {
  if (claims.length === 0) return null;
  const { box, mark } = claimLooks[kind];
  return (
    <section className={box}>
      <h3 className="mb-0.5">{title}</h3>
      <ul>
        {claims.map((claim) => {
          const key = "need" in claim ? claim.need : claim.key;
          return (
            <li key={key} className={`${diamond} ${mark}`}>
              {claim.text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function unconfirmedKindClaim(
  match: Match,
  askedKind?: Needs["homeKind"],
): DisplayedClaim[] {
  if (askedKind !== undefined || match.listing.facts.homeKind !== null)
    return [];
  return [{ key: "homeKind", text: "Depa entero (obligatorio): no indicado" }];
}

function OpenReasons({
  match,
  place,
  askedKind,
}: {
  match: Match;
  place?: string;
  askedKind?: Needs["homeKind"];
}) {
  const { unknowns, tradeoffs, reasons } = match.explanation;
  return (
    <div className="mt-1 flex flex-col gap-2">
      {place && <p className="font-bold">{place}</p>}
      <Claims
        kind="unknown"
        title="Por confirmar"
        claims={[...unconfirmedKindClaim(match, askedKind), ...unknowns]}
      />
      <Claims
        kind="reason"
        title="Por qué encaja"
        claims={reasons.slice(0, matchConfig.openReasons)}
      />
      <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
    </div>
  );
}

function AllReasons({
  match,
  askedKind,
}: {
  match: Match;
  askedKind?: Needs["homeKind"];
}) {
  const { unknowns, tradeoffs, reasons } = match.explanation;
  return (
    <div className="grid gap-2.5 @min-[46rem]:grid-cols-[1fr_1.15fr_1.7fr] @min-[46rem]:gap-4.5">
      <Claims
        kind="unknown"
        title="Por confirmar"
        claims={[...unconfirmedKindClaim(match, askedKind), ...unknowns]}
      />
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

function detailsLabel(photos: number): string {
  if (photos === 0) return "Ver detalles";
  return photos === 1
    ? "Ver detalles y foto"
    : `Ver detalles y ${photos} fotos`;
}

function Details({
  match,
  gallery,
  currency,
  askedKind,
  question,
  children,
}: {
  match: Match;
  gallery?: Gallery;
  currency: Currency;
  askedKind?: Needs["homeKind"];
  question: ReactNode;
  children: ReactNode;
}) {
  const { url } = match.listing.source;
  const others = otherRows(match, currency, askedKind);
  const condition = isRoom(match.listing.facts.homeKind)
    ? tenantConditionText(match.listing.facts.tenantPreference)
    : undefined;
  return (
    <details data-why>
      <summary className={disclosureClass}>
        {detailsLabel(gallery?.addresses.length ?? 0)}
      </summary>
      <div className="space-y-2.5 @min-[46rem]:space-y-3.5 @min-[46rem]:pb-2">
        {gallery && <PhotoGrid gallery={gallery} />}
        {children}
        {condition && (
          <p>
            El aviso pide: <strong>{condition}</strong>.
          </p>
        )}
        {url && (
          <div>
            <SourceLink url={url} tight />
          </div>
        )}
        <div className="border-t border-line pt-2.5 empty:hidden @min-[46rem]:max-w-95">
          {question}
        </div>
        {others.length > 0 && (
          <details className="-mt-2.5 @min-[46rem]:max-w-95">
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
    <dd className="font-display text-[1.75rem] leading-[1.05] font-bold @min-[46rem]:text-[2.375rem]">
      {formatMoney({ amount: Math.round(amount), currency })}
      {status === "incomplete" && (
        <>
          {" "}
          <small className="font-sans text-sm font-normal @min-[46rem]:block">
            (incompleto)
          </small>
        </>
      )}
    </dd>
  );
}

function Money({ cost, prices }: { cost: MonthlyCost; prices: FactRow[] }) {
  return (
    <dl className="mt-1 mb-1.5 @min-[46rem]:mt-0 @min-[46rem]:mb-2 @min-[46rem]:text-right">
      <div>
        <dt className="text-sm text-muted">Costo al mes</dt>
        <Cost cost={cost} />
      </div>
      {prices.map(({ label, value, missing }) => (
        <div
          key={label}
          className="flex justify-between gap-3 text-[0.9375rem] @min-[46rem]:justify-end"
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

export function seenDay(seen: Date): string {
  const day = seen.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    timeZone: "America/Lima",
  });
  return day.replace(/\.$/, "");
}

function unconfirmedSince(seen: Date | undefined): string | undefined {
  if (!seen || Date.now() - seen.getTime() <= unconfirmedAfterMs) return;
  return seenDay(seen);
}

export function SharedBy({
  name,
  seenOn: day,
}: {
  name: string;
  seenOn?: string;
}) {
  const clip = day
    ? ""
    : "truncate group-has-[details[data-why][open]]:whitespace-normal @min-[46rem]:whitespace-normal";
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

export function HomeTile({
  id,
  number,
  gallery,
  laid,
}: {
  id: string;
  number?: number;
  gallery?: Gallery;
  laid?: TileLaid;
}) {
  return (
    <div className="absolute top-0 left-0 size-22 overflow-hidden rounded-br-card @min-[46rem]:h-full @min-[46rem]:w-38 @min-[46rem]:rounded-br-none @min-[46rem]:group-has-[details[data-why][open]]:h-38 @min-[46rem]:group-has-[details[data-why][open]]:rounded-br-card">
      <Tile id={id} laid={laid} className="size-full" />
      {gallery && <TilePhoto key={gallery.addresses[0]} gallery={gallery} />}
      {number !== undefined && (
        <span className="pointer-events-none absolute top-0 left-0 z-[2] flex size-7 items-center justify-center rounded-br-control bg-card font-display text-lg font-bold @min-[46rem]:size-9.5 @min-[46rem]:text-[1.4375rem]">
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
  unclearKind,
}: {
  explanation: Match["explanation"];
  explaining: boolean;
  unclearKind: boolean;
}) {
  const toConfirm = [
    ...(unclearKind ? ["si es un depa entero"] : []),
    ...unknowns
      .filter(({ priority }) => priority === "must")
      .map(({ need }) => needLabels[need]),
  ];
  const [mainReason] = reasons;
  return (
    <>
      {toConfirm.length > 0 && (
        <p
          className={`${waitClass} mt-1 mb-1.5 @min-[46rem]:w-fit ${hiddenWhenOpen}`}
        >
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
  askedKind,
}: {
  match: Match;
  currency: Currency;
  explaining: boolean;
  question: ReactNode;
  moved?: string;
  number?: number;
  openReasons?: boolean;
  place?: string;
  askedKind?: Needs["homeKind"];
}) {
  const { listing, cost, explanation } = match;
  const [, ...prices] = matchRows(match, currency);
  const district = listing.facts.district ?? "Distrito no indicado";
  const title = homeTitle(listing.facts.homeKind, listing.facts.district);
  const unclearKind =
    askedKind === undefined && listing.facts.homeKind === null;
  const photos = listing.sharedBy === undefined ? undefined : listing.photos;
  const home = number === undefined ? "aviso" : `aviso ${number}`;
  const gallery = photos && {
    id: listing.id ?? "",
    district,
    home: `${home}, ${district}`,
    addresses: [photos.first, ...(photos.rest ?? [])],
    site: photos.site,
    url: listing.source.url,
  };
  return (
    <li className={`@container group ${number === undefined ? "py-1.5" : ""}`}>
      <div className="relative overflow-hidden rounded-card bg-card @min-[46rem]:min-h-38 @min-[46rem]:pb-2 @min-[46rem]:pl-38">
        <HomeTile id={listing.id ?? ""} number={number} gallery={gallery} />
        <div className="min-h-22 pt-2 pr-4 pl-25.5 @min-[46rem]:grid @min-[46rem]:min-h-0 @min-[46rem]:grid-cols-[minmax(0,1fr)_16.25rem] @min-[46rem]:gap-x-4 @min-[46rem]:pt-4 @min-[46rem]:pr-5.5 @min-[46rem]:pl-5.5">
          <div>
            <h2 className="text-[1.3125rem] leading-[1.1] @min-[46rem]:text-[1.625rem]">
              {title}
            </h2>
            {listing.sharedBy !== undefined && (
              <SharedBy
                name={listing.sharedBy}
                seenOn={unconfirmedSince(listing.lastSeenAt)}
              />
            )}
            {moved && <p className="text-sm font-semibold">{moved}</p>}
          </div>
          <Money cost={cost} prices={prices} />
        </div>
        <div className="px-4 @min-[46rem]:pr-4 @min-[46rem]:pl-5.5">
          {openReasons ? (
            <OpenReasons match={match} place={place} askedKind={askedKind} />
          ) : (
            <ReasonsSummary
              explanation={explanation}
              explaining={explaining}
              unclearKind={unclearKind}
            />
          )}
          <Details
            match={match}
            gallery={gallery}
            currency={currency}
            askedKind={askedKind}
            question={question}
          >
            {openReasons ? (
              <MoreReasons match={match} />
            ) : (
              <AllReasons match={match} askedKind={askedKind} />
            )}
          </Details>
        </div>
      </div>
    </li>
  );
}
