import { sourceUrl } from "@/lib/source-url";

export function SiteFooter() {
  return (
    <footer className="border-t border-current/15 px-6 py-4 text-sm">
      encaja es software libre (AGPL-3.0).{" "}
      <a href={sourceUrl()} className="underline">
        Código fuente
      </a>
    </footer>
  );
}
