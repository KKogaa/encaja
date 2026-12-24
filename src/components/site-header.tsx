import Link from "next/link";
import type { ReactNode } from "react";

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center justify-between border-b border-line bg-card px-5 md:px-8">
      <Link
        href="/"
        className="flex min-h-11 items-center font-display text-2xl font-bold tracking-tight"
      >
        encaja
      </Link>
      <nav className="flex gap-5 text-[0.9375rem] *:inline-flex *:min-h-11 *:cursor-pointer *:items-center">
        {children}
      </nav>
    </header>
  );
}
