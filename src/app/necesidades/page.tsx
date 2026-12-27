import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getCredits } from "@/modules/credits/data";
import { saveNeedsAction } from "@/modules/needs/actions";
import { getOwnNeeds } from "@/modules/needs/data";
import { NeedsForm } from "@/modules/needs/needs-form";
import { accountMark } from "@/server/account-mark";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Tus necesidades · encaja" };

async function ownData(ownerId: string) {
  const [stored, credits] = await Promise.all([
    getOwnNeeds(ownerId),
    getCredits(ownerId, "shortlist"),
  ]);
  return { stored, credits };
}

export default async function NeedsPage({
  searchParams,
}: {
  searchParams?: Promise<{ editar?: string }>;
}) {
  await connection();
  const [user, params] = await Promise.all([optionalUser(), searchParams]);
  const account = user && {
    ...(await ownData(user.id)),
    mark: accountMark(user.id),
    save: saveNeedsAction,
  };

  return (
    <Page title={<PageTitle>¿Qué necesitas?</PageTitle>} overlap>
      <NeedsForm
        key={user?.id}
        account={account ?? undefined}
        edit={params?.editar === "1"}
      />
    </Page>
  );
}
