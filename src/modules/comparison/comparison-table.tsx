"use client";

import { Button, buttonClass } from "@/components/button";
import { Icon } from "@/components/icon";
import { ComparedMapLink } from "@/modules/shortlist/map-link";
import { TileRows } from "@/components/tile";

import { useState } from "react";
import { rentalHeading, saleHeading } from "@/modules/listings/home-title";
import {
  AdvertColumn,
  AdvertHint,
  AdvertRows,
  SourceLink,
} from "@/modules/listings/listing-facts";
import type { Advert, SharedSource } from "@/modules/listings/schema";
import { HomePhoto } from "@/modules/shortlist/home-photo";
import type { ComparedHomes } from "./compare-homes";
import {
  addressLabel,
  compareRows,
  type Cell,
  type CompareRow,
} from "./compare-rows";
import { compareSaleRows, totalPriceLabel } from "./compare-sale-rows";

const money = /^(S\/|US\$) [\d,.]+$/;
const costLabel = "Costo al mes";
const incomplete = " (incompleto)";
const softHyphenated = " (incom\u00adpleto)";
const tableDesktopWidth = 860;

function photoSizes(columns: number): string {
  return `(min-width: 50rem) ${Math.ceil(tableDesktopWidth / columns)}px, ${Math.ceil(100 / columns)}vw`;
}

const roomy = {
  head: "px-2.5 md:px-4.5",
  name: "text-lg md:text-2xl",
  label: "px-2.5 text-sm md:px-4.5",
  cell: "px-2.5 md:px-4.5",
  value: "text-base",
  amount: "",
  cost: "text-[1.375rem] md:text-[2rem]",
  price: "text-[0.9375rem] md:text-[2rem]",
  aside: "text-sm",
  broken: "text-sm",
};

const dense: typeof roomy = {
  head: "px-1 md:px-3",
  name: "text-xs min-[390px]:text-[0.8125rem] md:text-xl",
  label: "px-1 text-[0.8125rem] md:px-3 md:text-sm",
  cell: "px-1 md:px-3",
  value: "text-[0.8125rem] md:text-base",
  amount: "text-xs min-[390px]:text-[0.8125rem] md:text-base",
  cost: "text-xs min-[390px]:text-sm md:text-[1.625rem]",
  price: "text-xs md:text-[1.625rem]",
  aside: "text-xs md:text-sm",
  broken: "text-xs md:text-sm",
};

type Sizes = typeof roomy;
const cellStyle = "pb-2.5 pt-0.5 align-top break-words hyphens-auto";

function Cost({
  value,
  size,
  many,
  sale,
}: {
  value: string;
  size: Sizes;
  many: boolean;
  sale: boolean;
}) {
  const amount = value.replace(incomplete, "");
  return (
    <>
      <span
        className={`block font-display font-bold leading-[1.15] ${sale ? size.price : `whitespace-nowrap ${size.cost}`}`}
      >
        {amount}
      </span>
      {amount !== value && " "}
      {amount !== value && (
        <span
          className={`block font-normal hyphens-manual [overflow-wrap:normal] ${size.aside}`}
        >
          {(many ? softHyphenated : incomplete).trimStart()}
        </span>
      )}
    </>
  );
}

const unstatedStyle = "font-normal italic text-muted";

function valueStyle(value: string, unstated: boolean, size: Sizes) {
  if (unstated) return unstatedStyle;
  return money.test(value) ? `whitespace-nowrap ${size.amount}` : "";
}

const addressStyle =
  "font-normal wrap-break-word hyphens-auto max-md:line-clamp-4 md:block";

function partStyle({ missing, broken }: Cell): string {
  if (missing) return unstatedStyle;
  return broken ? "font-bold text-danger" : "";
}

function Value({
  cell: { value, note, missing, broken, parts, map },
  number,
  cost,
  sale,
  address,
  size,
  many,
}: {
  cell: Cell;
  number: number;
  address: boolean;
  cost: boolean;
  sale: boolean;
  size: Sizes;
  many: boolean;
}) {
  const unstated = missing && !value.endsWith(incomplete);
  const verdictOnly = broken && value === "No cumple";
  const priced = cost && !unstated;
  if (parts)
    return (
      <td className={`${cellStyle} ${size.cell} ${size.value}`}>
        {parts.map((part) => (
          <span
            key={part.value}
            className={`block ${size.broken} ${partStyle(part)}`}
          >
            {part.value}
          </span>
        ))}
      </td>
    );
  return (
    <td className={`${cellStyle} ${size.cell} ${size.value}`}>
      {priced && <Cost value={value} size={size} many={many} sale={sale} />}
      {!priced && !verdictOnly && (
        <span
          className={
            address && !unstated
              ? addressStyle
              : valueStyle(value, unstated, size)
          }
        >
          {value}
        </span>
      )}
      {map && (
        <span className="block">
          <ComparedMapLink map={map} number={number} many={many} />
        </span>
      )}
      {note && (
        <span className={`block font-normal text-muted ${size.aside}`}>
          {note}
        </span>
      )}
      {broken && (
        <span className={`block font-bold text-danger ${size.broken}`}>
          No cumple
        </span>
      )}
    </td>
  );
}

function Rows({
  rows,
  size,
  many,
}: {
  rows: CompareRow[];
  size: Sizes;
  many: boolean;
}) {
  return rows.map(({ label, cells }) => (
    <tbody key={label} className="border-t border-line">
      <tr>
        <th
          scope="rowgroup"
          colSpan={cells.length}
          className={`pt-2 text-left font-normal text-muted ${size.label}`}
        >
          {label}
        </th>
      </tr>
      <tr className="font-semibold tabular-nums">
        {cells.map((cell, position) => (
          <Value
            key={position}
            cell={cell}
            number={position + 1}
            cost={
              label.startsWith(costLabel) || label.startsWith(totalPriceLabel)
            }
            sale={label.startsWith(totalPriceLabel)}
            address={label === addressLabel}
            size={size}
            many={many}
          />
        ))}
      </tr>
    </tbody>
  ));
}

type LinkedHome = {
  id?: string;
  title: string;
  below: string;
  fullTitle: string;
  facts: { district: string | null };
  source: SharedSource;
};

function placeName({ fullTitle }: LinkedHome): string {
  return fullTitle;
}

function CellAdverts({
  home,
  adverts,
  many,
  open,
  onToggle,
}: {
  home: LinkedHome;
  adverts: Advert[];
  many: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const count = `${adverts.length} avisos`;
  const look = buttonClass({
    kind: "quiet",
    size: "small",
    compact: true,
    className: `-ml-3 inline-flex w-fit max-md:-ml-1.5 max-md:gap-0.5! max-md:px-1.5 max-md:text-left max-md:text-sm max-md:[&>svg]:size-4 md:hidden! ${open ? "[&>svg]:rotate-180" : ""}`,
  });
  return (
    <>
      {many && (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={look}
        >
          {count}
          <span className="sr-only"> de {placeName(home)}</span>
          <Icon name="chevron-down" />
        </button>
      )}
      <div className={`pt-2 ${many ? "max-md:hidden" : ""}`}>
        <p className="font-semibold">{count}</p>
        <AdvertColumn
          adverts={adverts}
          linkClass={many ? "max-md:text-xs!" : ""}
        />
      </div>
    </>
  );
}

function Links({
  homes,
  size,
  many,
  sale,
}: {
  homes: LinkedHome[];
  size: Sizes;
  many: boolean;
  sale: boolean;
}) {
  const [openId, setOpenId] = useState<string>();
  const opened = homes.find(({ id }) => id !== undefined && id === openId);
  const adverts = opened?.source.adverts;
  return (
    <tfoot className="border-t border-line">
      <tr>
        {homes.map((home) => (
          <td
            key={home.id}
            className={`py-1 align-top max-md:[&_a]:-ml-1.5 max-md:[&_a]:gap-1 max-md:[&_a]:px-1.5 max-md:[&_a]:text-left max-md:[&_a]:text-sm ${size.cell} ${size.aside}`}
          >
            {home.source.adverts && (
              <CellAdverts
                home={home}
                adverts={home.source.adverts}
                many={many}
                open={home === opened}
                onToggle={() =>
                  setOpenId(home === opened ? undefined : home.id)
                }
              />
            )}
            {!home.source.adverts && home.source.url && (
              <SourceLink url={home.source.url} />
            )}
          </td>
        ))}
      </tr>
      {opened && adverts && (
        <tr className="border-t border-line md:hidden">
          <td colSpan={homes.length} className="px-2.5 py-3 md:px-4.5">
            <section className="max-w-[26rem]">
              <h3 className="text-lg font-bold">{placeName(opened)}</h3>
              <AdvertHint adverts={adverts} sale={sale} />
              <AdvertRows adverts={adverts} />
            </section>
          </td>
        </tr>
      )}
    </tfoot>
  );
}

function view(compared: ComparedHomes) {
  if (compared.operation === "buy")
    return {
      ...compareSaleRows(compared.needs, compared.homes),
      homes: compared.homes.map(({ listing }) => {
        const heading = saleHeading(listing.facts);
        return {
          ...listing,
          title: heading.short,
          below: heading.shortBelow,
          fullTitle: heading.title,
          photo: undefined,
        };
      }),
    };
  return {
    ...compareRows(compared.needs, compared.homes),
    homes: compared.homes.map(({ listing }) => {
      const address =
        listing.sharedBy === undefined ? undefined : listing.address;
      const heading = rentalHeading(listing.facts, address);
      return {
        ...listing,
        title: heading.short,
        below: heading.shortBelow,
        fullTitle: heading.title,
        photo:
          listing.sharedBy === undefined ? undefined : listing.photos?.first,
      };
    }),
  };
}

export function ComparisonTable({ compared }: { compared: ComparedHomes }) {
  const [showSame, setShowSame] = useState(false);
  const { rows, same, homes } = view(compared);
  const sale = compared.operation === "buy";
  const many = homes.length > 3;
  const size = many ? dense : roomy;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-card bg-card">
        {sale && (
          <p className="mx-2.5 my-2.5 w-fit rounded bg-primary px-2 py-0.5 text-sm font-bold text-on-primary md:mx-4.5">
            En venta
          </p>
        )}
        <table className="w-full table-fixed">
          <caption className="sr-only">Comparación de avisos</caption>
          <thead>
            <tr>
              {homes.map((home) => {
                const district = home.facts.district ?? "Distrito no indicado";
                return (
                  <th
                    key={home.id}
                    scope="col"
                    className="pb-2.5 text-left align-top"
                  >
                    <div className="relative mb-2 h-16 w-full overflow-hidden md:h-27.5">
                      <TileRows id={home.id ?? ""} className="size-full" />
                      {home.photo && (
                        <HomePhoto
                          key={home.photo}
                          address={home.photo}
                          alt={`Foto del aviso, ${district}`}
                          sizes={photoSizes(homes.length)}
                        />
                      )}
                    </div>
                    <span
                      className={`block break-words font-display font-bold leading-[1.1] hyphens-auto ${size.head} ${size.name}`}
                    >
                      {home.title}
                    </span>
                    <span
                      className={`block font-sans font-normal text-muted ${size.head} ${size.aside}`}
                    >
                      {home.below}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <Rows rows={rows} size={size} many={many} />
          {showSame && <Rows rows={same} size={size} many={many} />}
          {homes.some(({ source }) => source.url) && (
            <Links homes={homes} size={size} many={many} sale={sale} />
          )}
        </table>
      </div>
      {sale && (
        <p className="text-sm text-muted">
          Los precios no incluyen alcabala ni gastos notariales.
        </p>
      )}
      {same.length > 0 && (
        <Button
          type="button"
          kind="quiet"
          aria-expanded={showSame}
          onClick={() => setShowSame(!showSame)}
        >
          {showSame ? "Ocultar iguales" : "Ver iguales"}
          <span className={showSame ? "rotate-180" : undefined}>
            <Icon name="chevron-down" />
          </span>
        </Button>
      )}
    </div>
  );
}
