import { disclosureClass } from "@/components/link";
import { waitClass } from "@/components/notice";
import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { ListingFacts, SourceLink } from "@/modules/listings/listing-facts";
import { MortgageEstimate } from "@/modules/mortgage/mortgage-estimate";
import { needLabels } from "./labels";
import { Claims, HomeTile, seenDay, SharedBy } from "./match-item";
import {
  pricePerM2Value,
  saleMaintenanceValue,
  saleOtherRows,
  saleSummary,
  saleTitle,
  sellerQuestions,
  type SellerQuestion,
} from "./sale-rows";
import type { SaleMatch } from "./sale-schema";

const hiddenWhenOpen = "group-has-[details[data-why][open]]:hidden";
const missingClass = "text-muted italic";

function TotalPrice({ match }: { match: SaleMatch }) {
  const { totalPrice, listing } = match;
  const published = listing.facts.salePrice;
  if (totalPrice.status === "unknown") {
    return (
      <dd
        className={
          published ? "font-semibold" : `text-[1.3125rem] ${missingClass}`
        }
      >
        {published ? formatMoney(published) : notStated}
      </dd>
    );
  }
  const { amount, currency } = totalPrice;
  return (
    <dd className="font-display text-[1.75rem] leading-[1.05] font-bold @min-[46rem]:text-[2.375rem]">
      {formatMoney({ amount: Math.round(amount), currency })}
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
    <div className="flex justify-between gap-3 text-[0.9375rem] @min-[46rem]:justify-end">
      <dt className="whitespace-nowrap text-muted">{label}</dt>
      <dd className={value === null ? missingClass : "font-semibold"}>
        {value ?? notStated}
      </dd>
    </div>
  );
}

function SalePriceBlock({ match }: { match: SaleMatch }) {
  const published = convertedFrom(match);
  return (
    <div className="mt-1 mb-1.5 -ml-21.5 @min-[46rem]:mt-0 @min-[46rem]:mb-2 @min-[46rem]:ml-0 @min-[46rem]:text-right">
      <dl>
        <div>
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
    <div className={hiddenWhenOpen}>
      {unknowns.length > 0 && (
        <p className={`${waitClass} mt-1 mb-1.5 @min-[46rem]:w-fit`}>
          Por confirmar:{" "}
          {unknowns
            .map(({ need }) => needLabels[need].toLowerCase())
            .join(", ")}
        </p>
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
  const { url } = match.listing.source;
  const { tradeoffs, reasons } = match.explanation;
  const questions = sellerQuestions(match);
  const rows = saleOtherRows(match);
  return (
    <details data-why>
      <summary className={disclosureClass}>
        {detailsLabel(questions.length)}
      </summary>
      <div className="space-y-2.5 pb-2 @min-[46rem]:space-y-3.5">
        <Claims
          kind="unknown"
          title="Preguntas para el vendedor"
          claims={questions.map(questionClaim)}
        />
        <Claims kind="tradeoff" title="Lo que cedes" claims={tradeoffs} />
        <Claims kind="reason" title="Por qué encaja" claims={reasons} />
        {rows.length > 0 && (
          <div className="text-[0.9375rem] @min-[46rem]:max-w-95">
            <h3>Datos del aviso</h3>
            <ListingFacts rows={rows} />
          </div>
        )}
        {match.totalPrice.status === "known" && (
          <MortgageEstimate
            price={match.totalPrice.amount}
            currency={match.totalPrice.currency}
          />
        )}
        {url && (
          <div>
            <SourceLink url={url} tight />
          </div>
        )}
      </div>
    </details>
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
    <li className="@container group">
      <div className="relative overflow-hidden rounded-card bg-card @min-[46rem]:min-h-38 @min-[46rem]:pb-2 @min-[46rem]:pl-38">
        <HomeTile id={listing.id} number={number} />
        <div className="min-h-22 pt-2 pr-4 pl-25.5 @min-[46rem]:grid @min-[46rem]:min-h-0 @min-[46rem]:grid-cols-[minmax(0,1fr)_18.5rem] @min-[46rem]:gap-x-4 @min-[46rem]:pt-4 @min-[46rem]:pr-5.5 @min-[46rem]:pl-5.5">
          <div className="min-h-20 @min-[46rem]:min-h-0">
            <p className="w-fit rounded-control bg-primary px-2 text-sm font-bold text-on-primary">
              En venta
            </p>
            <h2 className="text-[1.3125rem] leading-[1.1] @min-[46rem]:text-[1.625rem]">
              {saleTitle(listing.facts)}
            </h2>
            <p>{saleSummary(listing.facts)}</p>
            {listing.sharedBy !== undefined && (
              <SharedBy name={listing.sharedBy} seenOn={seenOn} />
            )}
          </div>
          <SalePriceBlock match={match} />
        </div>
        <div className="px-4 @min-[46rem]:pr-4 @min-[46rem]:pl-5.5">
          <CardSummary match={match} />
          <SaleDetails match={match} />
        </div>
      </div>
    </li>
  );
}
