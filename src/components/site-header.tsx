import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/button";
import { TileArt, colourways } from "@/components/tile";

export function ConnectLink() {
  return (
    <ButtonLink
      href="/conectar"
      kind="secondary"
      compact
      className="px-4! max-md:hidden!"
    >
      Agregar a Claude o ChatGPT
    </ButtonLink>
  );
}

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center justify-between border-b border-line bg-card px-5 md:px-8">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2 font-display text-2xl font-bold tracking-tight"
      >
        <svg viewBox="0 0 100 100" aria-hidden="true" className="size-6.5">
          <TileArt motif="petal" colors={colourways[0]} />
        </svg>
        encaja
      </Link>
      <nav className="flex gap-5 text-[0.9375rem] *:inline-flex *:min-h-11 *:cursor-pointer *:items-center">
        {children}
      </nav>
    </header>
  );
}
