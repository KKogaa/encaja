import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { readingConfig } from "@/server/ai/reading-config";
import { describeNeedsAction, saveNeedsAction } from "@/modules/needs/actions";
import { getOwnNeeds } from "@/modules/needs/data";
import { NeedsForm } from "@/modules/needs/needs-form";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Tus necesidades · encaja" };

export default async function NeedsPage() {
  await connection();
  const user = await optionalUser();
  const account = user && {
    stored: await getOwnNeeds(user.id),
    save: saveNeedsAction,
  };

  return (
    <Page>
      <PageTitle>¿Qué necesitas?</PageTitle>
      <NeedsForm
        key={user?.id}
        account={account ?? undefined}
        reader={{
          read: describeNeedsAction,
          maxTextLength: readingConfig().maxTextLength,
        }}
      />
    </Page>
  );
}
