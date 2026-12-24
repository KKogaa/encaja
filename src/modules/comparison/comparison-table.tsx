"use client";

import { TextButton } from "@/components/link";

import { useState } from "react";
import { SourceLink } from "@/modules/listings/listing-facts";
import type { Needs } from "@/modules/needs/schema";
import type { Match } from "@/modules/shortlist/schema";
import { compareRows, type Cell, type CompareRow } from "./compare-rows";

const cellStyle = "px-1 py-2 align-top break-words hyphens-auto";

function Value({ value, missing, broken }: Cell) {
  return (
    <td
      className={`${cellStyle} ${missing ? "italic text-muted" : ""} ${broken ? "text-danger" : ""}`}
    >
      {value}
      {broken && value !== "No cumple" && (
        <span className="block font-bold">No cumple</span>
      )}
    </td>
  );
}

function Values({ cells }: { cells: Cell[] }) {
  return cells.map((cell, position) => <Value key={position} {...cell} />);
}

function Rows({ rows }: { rows: CompareRow[] }) {
  return rows.map(({ label, cells }) => (
    <tbody key={label} className="border-t border-line">
      <tr>
        <th
          scope="rowgroup"
          colSpan={cells.length}
          className="px-1 pt-3 text-left text-sm font-normal text-muted"
        >
          {label}
        </th>
      </tr>
      <tr className="font-semibold">
        <Values cells={cells} />
      </tr>
    </tbody>
  ));
}

export function ComparisonTable({
  needs,
  homes,
}: {
  needs: Needs;
  homes: Match[];
}) {
  const [showSame, setShowSame] = useState(false);
  const { rows, same } = compareRows(needs, homes);
  return (
    <div className="space-y-4">
      <table
        className={`w-full table-fixed sm:text-base ${homes.length > 3 ? "text-[0.8125rem]" : "text-sm"}`}
      >
        <caption className="sr-only">Comparación de avisos</caption>
        <thead>
          <tr>
            {homes.map(({ listing }) => (
              <th
                key={listing.id}
                scope="col"
                className={`${cellStyle} text-left`}
              >
                {listing.facts.district ?? "Distrito no indicado"}
              </th>
            ))}
          </tr>
        </thead>
        <Rows rows={rows} />
        {showSame && <Rows rows={same} />}
        {homes.some(({ listing }) => listing.source.url) && (
          <tfoot className="border-t border-line">
            <tr>
              {homes.map(({ listing }) => (
                <td key={listing.id} className={cellStyle}>
                  {listing.source.url && (
                    <SourceLink url={listing.source.url} />
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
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
