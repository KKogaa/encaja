import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/button";
import { TileArt, colourways } from "@/components/tile";

const connectName = "Agregar a Claude o ChatGPT";

function ConnectLink({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <ButtonLink
      href="/conectar"
      kind="secondary"
      compact
      className={`whitespace-nowrap ${className}`}
    >
      {children}
    </ButtonLink>
  );
}

export function SiteHeader({
  connect = false,
  children,
}: {
  connect?: boolean;
  children: ReactNode;
}) {
  return (
    <header className="border-b border-line bg-card px-5 md:px-8">
      <div className="flex min-h-14 items-center justify-between">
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
          {connect && (
            <ConnectLink className="max-md:px-3! max-md:text-[0.9375rem]! max-[360px]:hidden! md:px-4!">
              <span className="md:hidden">
                Conectar IA<span className="sr-only">: {connectName}</span>
              </span>
              <span className="max-md:hidden">{connectName}</span>
            </ConnectLink>
          )}
          {children}
        </nav>
      </div>
      {connect && (
        <div className="flex justify-end pb-2 min-[360px]:hidden">
          <ConnectLink className="min-h-11! px-3! text-[0.9375rem]!">
            {connectName}
          </ConnectLink>
        </div>
      )}
    </header>
  );
}
