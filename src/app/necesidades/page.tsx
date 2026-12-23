import type { Metadata } from "next";
import { NeedsForm } from "@/modules/needs/needs-form";

export const metadata: Metadata = { title: "Tus necesidades · encaja" };

export default function NeedsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-16">
      <h1 className="text-3xl font-semibold">¿Qué necesitas?</h1>
      <p>
        Marca cada necesidad como imprescindible o deseable. El presupuesto y el
        distrito son obligatorios.
      </p>
      <NeedsForm />
    </main>
  );
}
