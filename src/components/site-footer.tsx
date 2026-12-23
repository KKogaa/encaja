import Link from "next/link";
import { sourceUrl } from "@/lib/source-url";
import { seller } from "@/modules/purchases/config";

export function SiteFooter() {
  return (
    <footer className="border-t border-current/15 px-6 py-4 text-sm">
      encaja es software libre (AGPL-3.0).{" "}
      <a href={sourceUrl()} className="underline">
        Código fuente
      </a>
      {seller() && (
        <nav className="mt-2 flex gap-4">
          <Link href="/terminos" className="underline">
            Términos
          </Link>
          <Link href="/reclamos" className="underline">
            Libro de reclamaciones
          </Link>
        </nav>
      )}
    </footer>
  );
}
