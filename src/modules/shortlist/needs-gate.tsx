import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice } from "@/components/notice";
import type { StoredNeeds } from "@/modules/needs/storage";

export function NextStep({ href, label }: { href: string; label: string }) {
  return <ButtonLink href={href}>{label}</ButtonLink>;
}

export function NeedsMissing({ status }: { status: StoredNeeds["status"] }) {
  const next = <NextStep href="/" label="Indicar lo que necesito" />;
  if (status === "empty")
    return (
      <Card className="space-y-4">
        <p>Primero, dinos qué necesitas.</p>
        {next}
      </Card>
    );
  return (
    <div className="space-y-4">
      <ErrorNotice>No pudimos leer tus necesidades.</ErrorNotice>
      {next}
    </div>
  );
}
