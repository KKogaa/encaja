"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Page, PageTitle } from "@/components/page";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <Page title={<PageTitle>Algo falló</PageTitle>}>
      <Card className="space-y-4">
        <p role="alert">No pudimos mostrar esta página.</p>
        <Button onClick={() => retry()}>Reintentar</Button>
      </Card>
    </Page>
  );
}
