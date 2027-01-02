import { Page, PageTitle } from "@/components/page";
import { LoadingSaved } from "@/modules/saved-homes/loading-saved";

export default function Loading() {
  return (
    <Page title={<PageTitle>Tus guardados</PageTitle>}>
      <LoadingSaved />
    </Page>
  );
}
