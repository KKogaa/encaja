import Link from "next/link";
import { CoveredDistricts } from "@/modules/districts/covered-districts";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-16">
      <h1 className="text-4xl font-semibold">encaja</h1>
      <p className="text-lg">Encuentra el depa que encaja contigo.</p>
      <p>
        <Link href="/necesidades" className="underline">
          Indica lo que necesitas
        </Link>
      </p>
      <section className="space-y-3">
        <h2 className="font-medium">Empezamos en estos distritos de Lima</h2>
        <CoveredDistricts />
      </section>
    </main>
  );
}
