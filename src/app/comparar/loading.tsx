import { Page, PageTitle } from "@/components/page";
import { ComparisonSkeleton } from "@/modules/comparison/comparison";

export default function Loading() {
  return (
    <Page title={<PageTitle>Compara</PageTitle>} overlap>
      <ComparisonSkeleton />
    </Page>
  );
}
