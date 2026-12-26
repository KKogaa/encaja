import { redirect } from "next/navigation";
import { connection } from "next/server";
import { StartFloor } from "@/components/start-floor";
import { getCredits } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { StartNeeds } from "@/modules/needs/start-needs";
import { explainShortlistAction } from "@/modules/shortlist/actions";
import { requestFor } from "@/modules/shortlist/own-shortlist";
import { saveVisitAction } from "@/modules/visits/actions";
import { getOwnVisits } from "@/modules/visits/data";
import { accountMark } from "@/server/account-mark";
import { readingConfig } from "@/server/ai/reading-config";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";
import { SignIn } from "@/server/auth/sign-in-button";

async function accountData(ownerId: string) {
  const [needs, { paid, ...credits }, visits] = await Promise.all([
    getOwnNeeds(ownerId),
    getCredits(ownerId, "shortlist"),
    getOwnVisits(ownerId),
  ]);
  return {
    mark: accountMark(ownerId),
    needs,
    credits,
    paid: needs.status === "saved" && paid.includes(requestFor(needs.needs)),
    visits,
    saveVisit: saveVisitAction,
    signIn: isClerkConfigured() ? <SignIn /> : undefined,
  };
}

export default async function HomePage() {
  await connection();
  const [user, districts] = await Promise.all([
    optionalUser(),
    listDistricts(),
  ]);
  const account = user ? await accountData(user.id) : undefined;
  if (account?.needs.status === "unreadable") redirect("/necesidades");

  return (
    <main className="group flex min-h-[calc(100dvh-57px)] flex-1 flex-col md:grid md:grid-cols-2">
      <div className="relative h-40 shrink-0 max-md:group-has-[[data-conversation]]:h-0 max-md:group-has-[[data-conversation]]:overflow-hidden md:order-2 md:h-auto">
        <div className="absolute inset-0">
          <div className="h-full md:sticky md:top-0 md:h-dvh md:max-h-full">
            <StartFloor className="block size-full" />
          </div>
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <h1 className="mx-auto w-full max-w-[860px] -mb-3 px-5 pt-3 text-xl group-has-[[data-conversation]]:sr-only md:mb-0 md:px-8 md:pt-8 md:text-3xl">
          Encuentra el depa que encaja contigo.
        </h1>
        <StartNeeds
          key={user?.id}
          account={account}
          districts={districts}
          explain={explainShortlistAction}
          maxTextLength={readingConfig().maxTextLength}
        />
      </div>
    </main>
  );
}
