import Link from "next/link";
import type { StoredNeeds } from "@/modules/needs/storage";

export function NextStep({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="bg-foreground text-background block rounded px-4 py-3 text-center font-semibold"
    >
      {label}
    </Link>
  );
}

export function NeedsMissing({ status }: { status: StoredNeeds["status"] }) {
  return (
    <div className="space-y-4">
      {status === "empty" ? (
        <p>Primero, dinos qué necesitas.</p>
      ) : (
        <p role="alert">No pudimos leer tus necesidades.</p>
      )}
      <NextStep href="/necesidades" label="Indicar lo que necesito" />
    </div>
  );
}
