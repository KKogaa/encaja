import Link from "next/link";
import { FooterFloor } from "@/components/footer-floor";
import { sourceUrl } from "@/lib/source-url";
import { assistantConfig } from "@/modules/assistant/config";
import { seller } from "@/modules/purchases/config";

function footerLinks() {
  const links = [{ href: "/creditos", label: "Cuánto cuesta" }];
  if (assistantConfig().enabled)
    links.push({ href: "/conectar", label: "Conectar IA" });
  if (seller())
    links.push(
      { href: "/terminos", label: "Términos" },
      { href: "/reclamos", label: "Libro de reclamaciones" },
    );
  return links;
}

export function SiteFooter() {
  return (
    <footer>
      <FooterFloor />
      <div className="relative mx-auto w-[calc(100%-2.5rem)] md:w-[calc(100%-4rem)] max-w-[53.75rem] space-y-2 rounded-t-card bg-background pt-4 pb-6 md:flex md:flex-wrap md:items-center md:justify-between md:gap-x-5 md:space-y-0 md:pt-3.5 md:pb-5 [[data-footer-floor]+&]:px-5 md:[[data-footer-floor]+&]:px-8">
        <nav
          aria-label="Pie de página"
          className="grid grid-cols-[auto_auto] gap-x-5 md:flex md:gap-x-6"
        >
          {footerLinks().map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-11 items-center font-bold underline-offset-4 hover:underline md:whitespace-nowrap"
            >
              {label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted">
          Software libre (AGPL-3.0).{" "}
          <a
            href={sourceUrl()}
            className="py-3.5 font-semibold text-foreground underline underline-offset-4 hover:decoration-2"
          >
            Código fuente
          </a>
        </p>
      </div>
    </footer>
  );
}
