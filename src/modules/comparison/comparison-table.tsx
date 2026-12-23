"use client";

import { useState } from "react";
import { SourceLink } from "@/modules/listings/listing-facts";
import type { Needs } from "@/modules/needs/schema";
import type { Match } from "@/modules/shortlist/schema";
import { compareRows, type Cell, type CompareRow } from "./compare-rows";

const cellStyle = "px-1 py-2 align-top break-words hyphens-auto";

function Value({ value, missing, broken }: Cell) {
  return (
    <td className={`${cellStyle} ${missing ? "italic" : ""}`}>
      {value}
      {broken && value !== "No cumple" && (
        <span className="block font-semibold">No cumple</span>
      )}
    </td>
  );
}

function Values({ cells }: { cells: Cell[] }) {
  return cells.map((cell, position) => <Value key={position} {...cell} />);
}

function Rows({ rows }: { rows: CompareRow[] }) {
  return rows.map(({ label, cells }) => (
    <tbody key={label} className="border-t border-current/15">
      <tr>
        <th
          scope="rowgroup"
          colSpan={cells.length}
          className="px-1 pt-3 text-left font-normal opacity-70"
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
      <table className="w-full table-fixed text-xs sm:text-base">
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
          <tfoot className="border-t border-current/15">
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
        <button
          type="button"
          aria-expanded={showSame}
          onClick={() => setShowSame(!showSame)}
          className="py-2 underline"
        >
          {showSame ? "Ocultar iguales" : "Ver iguales"}
        </button>
      )}
    </div>
  );
}
