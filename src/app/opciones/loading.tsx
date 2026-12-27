import { Page, PageTitle } from "@/components/page";
import { LoadingHomes } from "@/modules/shortlist/loading-homes";

export default function Loading() {
  return (
    <Page title={<PageTitle>Tus opciones</PageTitle>} overlap>
      <LoadingHomes />
    </Page>
  );
}
