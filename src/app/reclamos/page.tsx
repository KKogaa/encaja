import { ButtonAnchor } from "@/components/button";
import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { seller } from "@/modules/purchases/config";
import { Draft, SellerDetails } from "@/modules/purchases/seller-details";

export const metadata: Metadata = { title: "Libro de reclamaciones · encaja" };

const questions = [
  "¿Reclamo (por la compra) o queja (por la atención)?",
  "Nombre y documento:",
  "Domicilio y teléfono:",
  "Número de compra:",
  "Qué pasó:",
  "Qué pides:",
];

function complaintEmail(address: string): string {
  const subject = encodeURIComponent("Libro de reclamaciones");
  const body = encodeURIComponent(questions.join("\r\n\r\n"));
  return `mailto:${address}?subject=${subject}&body=${body}`;
}

export default async function ComplaintsPage() {
  await connection();
  const identity = seller();
  if (!identity) notFound();

  return (
    <Page
      overlap
      title={<PageTitle>Libro de reclamaciones</PageTitle>}
      intro="Escríbenos tu reclamo o queja. El correo ya trae las preguntas."
    >
      <div className="max-w-130 space-y-3">
        <Draft missing="falta la hoja de reclamación oficial." />
        <ButtonAnchor href={complaintEmail(identity.email)} stretch>
          Escribir por correo
        </ButtonAnchor>
        <SellerDetails seller={identity} />
      </div>
    </Page>
  );
}
