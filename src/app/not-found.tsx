import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { Page, PageTitle } from "@/components/page";

export default function NotFound() {
  return (
    <Page title={<PageTitle>No encontramos esta página</PageTitle>}>
      <Card className="space-y-4">
        {" "}
        <p>El enlace está mal escrito o la página ya no existe.</p>
        <ButtonLink href="/">Ir al inicio</ButtonLink>
      </Card>
    </Page>
  );
}
