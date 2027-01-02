import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { SourceLink } from "@/modules/listings/listing-facts";
import { MortgageEstimate } from "@/modules/mortgage/mortgage-estimate";
import {
  AdvertFacts,
  Amount,
  Claims,
  hiddenWhenOpen,
  HomeCard,
  HomeDetails,
  homeTitleClass,
  KindLabel,
  notCalculatedClass,
  PlaceLine,
  SharedBy,
  ToConfirm,
  WhyColumns,
} from "./home-card";
import { needLabels } from "./labels";
import { mapPlace } from "./map-place";
import { seenDay } from "./match-item";
import {
  pricePerM2Value,
  saleMaintenanceValue,
  saleOtherRows,
  saleSizeRows,
  saleSummary,
  saleTitle,
  sellerQuestions,
  type SellerQuestion,
} from "./sale-rows";
import type { SaleMatch } from "./sale-schema";

function TotalPrice({ match }: { match: SaleMatch }) {
  const { totalPrice, listing } = match;
  const published = listing.facts.salePrice;
  if (totalPrice.status === "unknown") {
    return (
      <dd className={published ? "font-semibold" : notCalculatedClass}>
        {published ? formatMoney(published) : notStated}
      </dd>
    );
  }
  return (
    <dd>
      <Amount money={totalPrice} />
    </dd>
  );
}

function convertedFrom({ totalPrice, listing }: SaleMatch): string | null {
  const published = listing.facts.salePrice;
  if (totalPrice.status === "unknown" || !published?.currency) return null;
  if (published.currency === totalPrice.currency) return null;
  return formatMoney(published);
}

function PriceRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-3 py-[7px]">
      <dt className="whitespace-nowrap text-muted">{label}</dt>
      <dd
        className={
          value === null ? "text-muted italic" : "text-right font-semibold"
        }
      >
        {value ?? notStated}
      </dd>
    </div>
  );
}

function SalePriceBlock({ match }: { match: SaleMatch }) {
  const published = convertedFrom(match);
  return (
    <div className="md:group-has-[details[data-why][open]]:w-80 md:group-has-[details[data-why][open]]:shrink-0">
      <dl className="divide-y divide-line text-[0.9375rem]">
        <div className="border-b-0!">
          <dt className="text-sm text-muted">Precio total</dt>
          <TotalPrice match={match} />
        </div>
        {published && <PriceRow label="Precio del aviso" value={published} />}
        <PriceRow label="Precio por m²" value={pricePerM2Value(match)} />
        <PriceRow
          label="Mantenimiento al mes"
          value={saleMaintenanceValue(match.listing.facts)}
        />
      </dl>
      <p className="text-sm text-muted">
        No incluye alcabala ni gastos notariales.
      </p>
    </div>
  );
}

function CardSummary({ match }: { match: SaleMatch }) {
  const { unknowns, reasons } = match.explanation;
  return (
    <div className={`flex flex-col gap-2.5 empty:hidden ${hiddenWhenOpen}`}>
      {unknowns.length > 0 && (
        <ToConfirm>
          Por confirmar:{" "}
          {unknowns
            .map(({ need }) => needLabels[need].toLowerCase())
            .join(", ")}
        </ToConfirm>
      )}
      {reasons[0] && <p>Por qué encaja: {reasons[0].text}</p>}
    </div>
  );
}

function questionClaim({ key, label, text, must }: SellerQuestion) {
  return {
    key,
    text: (
      <>
        <strong>
          {label}
          {must && " (obligatorio)"}:
        </strong>{" "}
        {notStated}. {text}
      </>
    ),
  };
}

function detailsLabel(questions: number): string {
  if (questions === 0) return "Ver detalles";
  return questions === 1
    ? "Ver detalles y 1 pregunta al vendedor"
    : `Ver detalles y ${questions} preguntas al vendedor`;
}

function SaleDetails({ match }: { match: SaleMatch }) {
  const { listing, totalPrice, explanation } = match;
  const { url } = listing.source;
  const { tradeoffs, reasons } = explanation;
  const questions = sellerQuestions(match);
  const size = saleSizeRows(listing.facts);
  const others = saleOtherRows(match);
  return (
    <HomeDetails label={detailsLabel(questions.length)}>
      <div className="flex flex-col gap-4 border-t border-line pt-3.5">
        <Claims
          kind="unknown"
          title="Preguntas para el vendedor"
          claims={questions.map(questionClaim)}
        />
        <WhyColumns
          claims={
            <>
              <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
              <Claims kind="reason" title="Por qué encaja" claims={reasons} />
            </>
          }
          facts={
            size.length + others.length > 0 && (
              <AdvertFacts asked={size} others={others} />
            )
          }
        />
        {totalPrice.status === "known" && (
          <MortgageEstimate
            price={totalPrice.amount}
            currency={totalPrice.currency}
          />
        )}
        {url && (
          <div>
            <SourceLink url={url} tight />
          </div>
        )}
      </div>
    </HomeDetails>
  );
}

export function SaleMatchItem({
  match,
  number,
}: {
  match: SaleMatch;
  number: number;
}) {
  const { listing, unconfirmed } = match;
  const seenOn =
    unconfirmed && listing.lastSeenAt ? seenDay(listing.lastSeenAt) : undefined;
  return (
    <HomeCard
      id={listing.id}
      number={number}
      heading={
        <>
          <KindLabel className="bg-primary text-on-primary">En venta</KindLabel>
          <h2 tabIndex={-1} className={homeTitleClass}>
            {saleTitle(listing.facts)}
          </h2>
          {listing.sharedBy !== undefined && (
            <PlaceLine
              address={listing.facts.address}
              map={mapPlace({
                address: listing.facts.address,
                district: listing.facts.district,
                coordinates: listing.coordinates,
              })}
              number={number}
              sale
            />
          )}
          <p className={hiddenWhenOpen}>{saleSummary(listing.facts)}</p>
          {listing.sharedBy !== undefined && (
            <SharedBy name={listing.sharedBy} seenOn={seenOn} />
          )}
        </>
      }
      price={<SalePriceBlock match={match} />}
    >
      <CardSummary match={match} />
      <SaleDetails match={match} />
    </HomeCard>
  );
}
