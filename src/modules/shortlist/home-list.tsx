"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import { Hint } from "@/components/field";
import { homeGrid } from "./home-card";
import { maxMatches } from "./schema";

/** The first homes that fit and, on request, the rest that already came with them. */
export function HomeList({
  ids,
  cards,
  paid = false,
}: {
  ids: string[];
  cards: ReactNode[];
  paid?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [openFor, setOpenFor] = useState<string>();
  const homes = JSON.stringify(ids);
  const open = openFor === homes;
  const rest = open ? 0 : Math.max(cards.length - maxMatches, 0);
  useEffect(() => {
    if (openFor === undefined) return;
    list.current?.children[maxMatches]
      ?.querySelector("h2")
      ?.focus({ preventScroll: true });
  }, [openFor]);
  return (
    <div className="flex w-full flex-col gap-3 md:gap-4">
      <ol ref={list} className={homeGrid}>
        {open ? cards : cards.slice(0, maxMatches)}
      </ol>
      {rest > 0 && (
        <div className="flex flex-col items-start gap-1.5">
          <Button
            type="button"
            kind="secondary"
            icon="chevron-down"
            onClick={() => setOpenFor(homes)}
          >
            Ver {rest} más
          </Button>
          {paid && <Hint>No usa créditos.</Hint>}
        </div>
      )}
    </div>
  );
}
