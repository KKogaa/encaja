import { TextLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { CoveredDistricts } from "@/modules/districts/covered-districts";

export default function HomePage() {
  return (
    <Page>
      <PageTitle>encaja</PageTitle>
      <p className="text-lg">Encuentra el depa que encaja contigo.</p>
      <p>
        <TextLink href="/necesidades" layout="standalone">
          Indica lo que necesitas
        </TextLink>
      </p>
      <section className="space-y-3">
        <h2>Empezamos en estos distritos de Lima</h2>
        <CoveredDistricts />
      </section>
    </Page>
  );
}
