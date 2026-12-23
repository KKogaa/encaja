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
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Libro de reclamaciones</h1>
      <Draft missing="falta la hoja de reclamación oficial." />
      <p>Escríbenos tu reclamo o queja. El correo ya trae las preguntas.</p>
      <a
        href={complaintEmail(identity.email)}
        className="bg-foreground text-background block rounded px-4 py-3 text-center font-semibold"
      >
        Escribir por correo
      </a>
      <SellerDetails seller={identity} />
    </main>
  );
}
