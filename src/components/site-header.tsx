import Link from "next/link";
import type { ReactNode } from "react";

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex items-center justify-between border-b border-current/15 px-6 py-3">
      <Link href="/" className="font-semibold">
        encaja
      </Link>
      <nav className="flex gap-4 text-sm">{children}</nav>
    </header>
  );
}
