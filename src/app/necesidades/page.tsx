import type { Metadata } from "next";
import { connection } from "next/server";
import { readingConfig } from "@/modules/needs/reading-config";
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
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">¿Qué necesitas?</h1>
      <NeedsForm
        key={user?.id}
        account={account ?? undefined}
        reader={{
          read: describeNeedsAction,
          maxTextLength: readingConfig().maxTextLength,
        }}
      />
    </main>
  );
}
