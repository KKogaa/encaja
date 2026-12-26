import { TextLink, linkClass } from "@/components/link";
import { sourceUrl } from "@/lib/source-url";
import { seller } from "@/modules/purchases/config";

export function SiteFooter() {
  return (
    <footer className="px-5 py-5 text-sm text-muted md:px-8">
      encaja es software libre (AGPL-3.0).{" "}
      <a href={sourceUrl()} className={`py-3.5 ${linkClass}`}>
        Código fuente
      </a>
      <nav className="flex flex-wrap gap-x-5">
        <TextLink href="/creditos" layout="standalone">
          Cuánto cuesta
        </TextLink>
        {seller() && (
          <>
            <TextLink href="/terminos" layout="standalone">
              Términos
            </TextLink>
            <TextLink href="/reclamos" layout="standalone">
              Libro de reclamaciones
            </TextLink>
          </>
        )}
      </nav>
    </footer>
  );
}
