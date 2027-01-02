import { buttonClass } from "@/components/button";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import { formatMoney, type FactRow } from "./fact-rows";
import type { Advert, Listing, SharedSource } from "./schema";

export function SourceLink({
  url,
  tight = false,
}: {
  url: string;
  tight?: boolean;
}) {
  const look = buttonClass({
    kind: "quiet",
    size: "small",
    compact: true,
    className: `-ml-3 inline-flex w-fit ${tight ? "min-h-[31px]! py-0!" : ""}`,
  });
  return (
    <a
      href={url}
      data-compact-target={tight ? 31 : undefined}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={look}
    >
      <Icon name="external" />
      Ver aviso original
    </a>
  );
}

function Site({ site }: { site: string }) {
  const [name, ...rest] = site.split(".");
  return (
    <span className="wrap-anywhere">
      {name}
      <wbr />
      {rest.map((part) => `.${part}`).join("")}
    </span>
  );
}

function Spoken({ at, of }: { at: number; of: number }) {
  return (
    <span className="sr-only">
      , aviso {at + 1} de {of}, en otra pestaña
    </span>
  );
}

function priceNote(adverts: Advert[], sale: boolean): string | undefined {
  if (!adverts.some(({ price }) => price)) return undefined;
  return sale
    ? "El precio cambia según el aviso."
    : "El alquiler cambia según el aviso.";
}

export function AdvertHint({
  adverts,
  sale,
}: {
  adverts: Advert[];
  sale: boolean;
}) {
  const note = priceNote(adverts, sale);
  return note ? <Hint>{note}</Hint> : null;
}

export function AdvertRows({ adverts }: { adverts: Advert[] }) {
  return (
    <ul className="divide-y divide-line">
      {adverts.map(({ site, url, price }, position) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="-mx-3 flex min-h-11.5 items-center justify-between gap-4 rounded-control px-3 py-1.5 font-bold text-primary hover:bg-tint-strong active:bg-quiet-pressed"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Icon name="external" />
              <Site site={site} />
              <Spoken at={position} of={adverts.length} />
            </span>
            {price && (
              <span className="font-semibold whitespace-nowrap text-foreground">
                {formatMoney(price)}
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function AdvertColumn({
  adverts,
  linkClass,
}: {
  adverts: Advert[];
  linkClass: string;
}) {
  return (
    <ul>
      {adverts.map(({ site, url, price }, position) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`flex min-h-11 flex-col justify-center gap-0! rounded-control py-1 leading-tight font-bold text-primary hover:bg-tint-strong md:-ml-2 md:px-2 md:text-base ${linkClass}`}
          >
            <Site site={site} />
            <Spoken at={position} of={adverts.length} />
            {price && (
              <span className="font-normal text-foreground">
                {formatMoney(price)}
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function AdvertList({
  adverts,
  sale = false,
  className = "",
}: {
  adverts: Advert[];
  sale?: boolean;
  className?: string;
}) {
  return (
    <section className={`max-w-[26rem] text-left ${className}`}>
      <h3>Publicado en {adverts.length} avisos</h3>
      <AdvertHint adverts={adverts} sale={sale} />
      <AdvertRows adverts={adverts} />
    </section>
  );
}

export function SourceLinks({
  source: { url, adverts },
  sale,
}: {
  source: SharedSource;
  sale?: boolean;
}) {
  if (adverts) return <AdvertList adverts={adverts} sale={sale} />;
  if (!url) return null;
  return (
    <div>
      <SourceLink url={url} tight />
    </div>
  );
}

export function labelWithAdverts(label: string, adverts?: Advert[]): string {
  if (!adverts) return label;
  const added = `y ${adverts.length} avisos`;
  return label.includes(" y ")
    ? `${label.replace(" y ", ", ")} ${added}`
    : `${label} ${added}`;
}

export function ListingFacts({
  rows,
  url,
  note,
  stacked = false,
}: {
  stacked?: boolean;
  rows: FactRow[];
  url?: Listing["source"]["url"];
  note?: string;
}) {
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-line">
        {rows.map(({ label, value, lines, detail, missing }) => (
          <div
            key={label}
            className={stacked ? "py-2" : "flex justify-between gap-4 py-2"}
          >
            <dt className={stacked ? "text-sm text-muted" : "text-muted"}>
              {label}
            </dt>
            <dd
              className={
                missing
                  ? "text-right whitespace-nowrap text-muted italic"
                  : stacked
                    ? "font-semibold wrap-anywhere"
                    : "text-right font-semibold"
              }
            >
              {lines
                ? lines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))
                : value}
              {detail && (
                <span className="block text-sm font-normal text-muted">
                  {detail}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {note && <Hint>{note}</Hint>}
      {url && <SourceLink url={url} />}
    </div>
  );
}
