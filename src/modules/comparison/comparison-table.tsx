"use client";

import { TextButton } from "@/components/link";
import { Tile } from "@/components/tile";

import { useState } from "react";
import { homeKindLabel } from "@/modules/listings/home-kind";
import { SourceLink } from "@/modules/listings/listing-facts";
import { HomePhoto } from "@/modules/shortlist/home-photo";
import { saleKindLabel } from "@/modules/shortlist/sale-rows";
import type { ComparedHomes } from "./compare-homes";
import { compareRows, type Cell, type CompareRow } from "./compare-rows";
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
  tile: "md:h-32.5",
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
  tile: "md:h-27.5",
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

function partStyle({ missing, broken }: Cell): string {
  if (missing) return unstatedStyle;
  return broken ? "font-bold text-danger" : "";
}

function Value({
  cell: { value, note, missing, broken, parts },
  cost,
  sale,
  size,
  many,
}: {
  cell: Cell;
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
        <span className={valueStyle(value, unstated, size)}>{value}</span>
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
          className={`pt-2 text-left font-medium text-muted ${size.label}`}
        >
          {label}
        </th>
      </tr>
      <tr className="font-semibold tabular-nums">
        {cells.map((cell, position) => (
          <Value
            key={position}
            cell={cell}
            cost={
              label.startsWith(costLabel) || label.startsWith(totalPriceLabel)
            }
            sale={label.startsWith(totalPriceLabel)}
            size={size}
            many={many}
          />
        ))}
      </tr>
    </tbody>
  ));
}

function view(compared: ComparedHomes) {
  if (compared.operation === "buy")
    return {
      ...compareSaleRows(compared.needs, compared.homes),
      homes: compared.homes.map(({ listing }) => ({
        ...listing,
        title: saleKindLabel(listing.facts.propertyType),
        photo: undefined,
      })),
    };
  return {
    ...compareRows(compared.needs, compared.homes),
    homes: compared.homes.map(({ listing }) => ({
      ...listing,
      title: homeKindLabel(listing.facts.homeKind),
      photo: listing.sharedBy === undefined ? undefined : listing.photos?.first,
    })),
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
      {sale && (
        <p className="w-fit rounded-control bg-primary px-2 text-sm font-bold text-on-primary">
          En venta
        </p>
      )}
      <div className="overflow-hidden rounded-card bg-card">
        <table className="w-full table-fixed">
          <caption className="sr-only">Comparación de avisos</caption>
          <thead>
            <tr>
              {homes.map((home, position) => {
                const district = home.facts.district ?? "Distrito no indicado";
                return (
                  <th
                    key={home.id}
                    scope="col"
                    className="pb-2.5 text-left align-top"
                  >
                    <div
                      className={`relative mb-2 aspect-square w-full overflow-hidden md:aspect-auto ${size.tile} ${position ? "border-l-4 border-card" : ""}`}
                    >
                      <Tile
                        id={home.id ?? ""}
                        grid="4x2"
                        className="size-full"
                      />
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
                      {district}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <Rows rows={rows} size={size} many={many} />
          {showSame && <Rows rows={same} size={size} many={many} />}
          {homes.some(({ source }) => source.url) && (
            <tfoot className="border-t border-line">
              <tr>
                {homes.map(({ id, source }) => (
                  <td
                    key={id}
                    className={`py-1 align-top ${size.cell} ${size.aside}`}
                  >
                    {source.url && <SourceLink url={source.url} />}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {sale && (
        <p className="text-sm text-muted">
          Los precios no incluyen alcabala ni gastos notariales.
        </p>
      )}
      {same.length > 0 && (
        <TextButton
          type="button"
          aria-expanded={showSame}
          onClick={() => setShowSame(!showSame)}
        >
          {showSame ? "Ocultar iguales" : "Ver iguales"}
        </TextButton>
      )}
    </div>
  );
}
