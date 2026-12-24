import { ButtonLink } from "@/components/button";
import { ErrorNotice } from "@/components/notice";
import type { StoredNeeds } from "@/modules/needs/storage";

export function NextStep({ href, label }: { href: string; label: string }) {
  return <ButtonLink href={href}>{label}</ButtonLink>;
}

export function NeedsMissing({ status }: { status: StoredNeeds["status"] }) {
  return (
    <div className="space-y-4">
      {status === "empty" ? (
        <p>Primero, dinos qué necesitas.</p>
      ) : (
        <ErrorNotice>No pudimos leer tus necesidades.</ErrorNotice>
      )}
      <NextStep href="/necesidades" label="Indicar lo que necesito" />
    </div>
  );
}
