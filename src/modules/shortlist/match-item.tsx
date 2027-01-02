import {
  tenantConditionText,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import { rentalHeading } from "@/modules/listings/home-title";
import {
  labelWithAdverts,
  SourceLinks,
} from "@/modules/listings/listing-facts";
import { SaveButton, SaveOutcomeNote } from "@/modules/saved-homes/save-button";
import { rentalSummary } from "@/modules/saved-homes/schema";
import type { Currency, Needs } from "@/modules/needs/schema";
import type { ReactNode } from "react";
import {
  AdvertFacts,
  Amount,
  Claims,
  hiddenWhenOpen,
  HomeCard,
  HomeDetails,
  homeLineClass,
  homeTitleClass,
  notCalculatedClass,
  PlaceLine,
  SharedBy,
  ToConfirm,
  WhyColumns,
  type DisplayedClaim,
} from "./home-card";
import { needLabels } from "./labels";
import { rentalMapPlace } from "./map-place";
import { matchConfig } from "./match-config";
import { askedRows, matchRows, otherRows } from "./match-rows";
import { PhotoGrid } from "./photo-gallery";
import { galleryOf, type Gallery } from "./photo-viewer";
import type { Match, MonthlyCost } from "./schema";

const unconfirmedAfterMs =
  matchConfig.unconfirmedAfterDays * 24 * 60 * 60 * 1000;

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
    <div className="flex flex-col gap-2.5">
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

function AllReasons({ explanation }: { explanation: Match["explanation"] }) {
  const { tradeoffs, reasons } = explanation;
  return (
    <>
      <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
      <Claims kind="reason" title="Por qué encaja" claims={reasons} />
    </>
  );
}

function MoreReasons({ explanation }: { explanation: Match["explanation"] }) {
  return (
    <Claims
      kind="reason"
      title="Más razones"
      claims={explanation.reasons.slice(matchConfig.openReasons)}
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
  openReasons,
  saveAction,
  saveAfter,
}: {
  match: Match;
  gallery?: Gallery;
  currency: Currency;
  askedKind?: Needs["homeKind"];
  question: ReactNode;
  openReasons: boolean;
  saveAction?: ReactNode;
  saveAfter?: ReactNode;
}) {
  const { listing, explanation } = match;
  const { source } = listing;
  const asked = askedRows(match);
  const others = otherRows(match, currency, askedKind).filter(
    ({ label, value }) =>
      !asked.some((row) => row.label === label && row.value === value),
  );
  const condition = isRoom(listing.facts.homeKind)
    ? tenantConditionText(listing.facts.tenantPreference)
    : undefined;
  return (
    <HomeDetails
      label={labelWithAdverts(
        detailsLabel(gallery?.addresses.length ?? 0),
        "adverts" in source ? source.adverts : undefined,
      )}
      action={saveAction}
      after={saveAfter}
    >
      {gallery && <PhotoGrid gallery={gallery} />}
      <div className="flex flex-col gap-4 border-t border-line pt-3.5">
        {!openReasons && (
          <Claims
            kind="unknown"
            title="Por confirmar"
            claims={[
              ...unconfirmedKindClaim(match, askedKind),
              ...explanation.unknowns,
            ]}
          />
        )}
        <WhyColumns
          claims={
            openReasons ? (
              <MoreReasons explanation={explanation} />
            ) : (
              <AllReasons explanation={explanation} />
            )
          }
          facts={<AdvertFacts asked={asked} others={others} />}
        />
        <div className="border-t border-line pt-3.5 empty:hidden">
          {question}
        </div>
        {condition && (
          <p>
            El aviso pide: <strong>{condition}</strong>.
          </p>
        )}
        <SourceLinks source={source} />
      </div>
    </HomeDetails>
  );
}

function Cost({ cost }: { cost: MonthlyCost }) {
  if (cost.status === "unknown")
    return <dd className={notCalculatedClass}>sin calcular</dd>;
  const { amount, currency, status } = cost;
  return (
    <dd>
      <Amount money={{ amount, currency }} />
      {status === "incomplete" && (
        <>
          {" "}
          <small className="block text-sm">(incompleto)</small>
        </>
      )}
    </dd>
  );
}

function Price({ cost, prices }: { cost: MonthlyCost; prices: FactRow[] }) {
  return (
    <dl className="shrink-0 text-sm">
      <div>
        <dt className="text-muted">Costo al mes</dt>
        <Cost cost={cost} />
      </div>
      {prices.map(({ label, value, missing }) => (
        <div key={label} className="flex flex-wrap gap-x-1">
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

function MainReason({
  text,
  explaining,
}: {
  text: string;
  explaining: boolean;
}) {
  return (
    <p aria-busy={explaining} className="relative font-medium">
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
    <div className={`flex flex-col gap-2.5 empty:hidden ${hiddenWhenOpen}`}>
      {mainReason && (
        <MainReason text={mainReason.text} explaining={explaining} />
      )}
      {toConfirm.length > 0 && (
        <ToConfirm>Por confirmar: {toConfirm.join(", ")}</ToConfirm>
      )}
    </div>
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
  const address = listing.sharedBy === undefined ? undefined : listing.address;
  const heading = rentalHeading(listing.facts, address);
  const unclearKind =
    askedKind === undefined && listing.facts.homeKind === null;
  const photos = listing.sharedBy === undefined ? undefined : listing.photos;
  const home = number === undefined ? "aviso" : `aviso ${number}`;
  const viewerTitle =
    number === undefined
      ? `Aviso, ${heading.title}`
      : `Aviso ${number}, ${heading.title}`;
  const gallery =
    photos &&
    galleryOf(photos, {
      id: listing.id ?? "",
      district: viewerTitle,
      home: `${home}, ${heading.title}`,
      ...(listing.sharedBy !== undefined && {
        save: rentalSummary(listing.facts),
      }),
      ...listing.source,
    });
  return (
    <HomeCard
      id={listing.id ?? ""}
      number={number}
      gallery={gallery}
      className={number === undefined ? "py-1.5" : ""}
      heading={
        <>
          <h2 tabIndex={-1} className={homeTitleClass}>
            {heading.title}
          </h2>
          {heading.line && <p className={homeLineClass}>{heading.line}</p>}
          {listing.sharedBy !== undefined && (
            <PlaceLine
              address={listing.address}
              map={rentalMapPlace(listing)}
              number={number}
              fromStreet={heading.from === "street"}
            />
          )}
          {listing.sharedBy !== undefined && (
            <SharedBy
              name={listing.sharedBy}
              seenOn={unconfirmedSince(listing.lastSeenAt)}
            />
          )}
          {moved && <p className="text-sm font-semibold">{moved}</p>}
        </>
      }
      price={<Price cost={cost} prices={prices} />}
    >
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
        openReasons={openReasons}
        saveAction={
          listing.sharedBy !== undefined && listing.id ? (
            <SaveButton
              id={listing.id}
              title={heading.title}
              home={rentalSummary(listing.facts)}
            />
          ) : undefined
        }
        saveAfter={
          listing.sharedBy !== undefined && listing.id ? (
            <SaveOutcomeNote id={listing.id} />
          ) : undefined
        }
      />
    </HomeCard>
  );
}
