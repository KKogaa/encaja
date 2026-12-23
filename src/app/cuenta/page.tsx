import type { Metadata } from "next";
import { connection } from "next/server";
import { deleteAccountAction } from "@/modules/account/actions";
import { DeleteAccount } from "@/modules/account/delete-account";
import { getBalance } from "@/modules/credits/data";
import { balanceText } from "@/modules/credits/labels";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";

export const metadata: Metadata = { title: "Tu cuenta · encaja" };

export default async function AccountPage() {
  await connection();
  const user = await optionalUser();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Tu cuenta</h1>
      {user ? (
        <>
          <p>{balanceText(await getBalance(user.id))}</p>
          <DeleteAccount deleteAccount={deleteAccountAction} />
        </>
      ) : (
        <p>
          {isClerkConfigured()
            ? "Ingresa para ver tu cuenta."
            : "Las cuentas aún no están disponibles."}
        </p>
      )}
    </main>
  );
}
