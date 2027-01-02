import { redirect } from "next/navigation";
import { connection } from "next/server";
import { StartFloor } from "@/components/start-floor";
import { alertsConfig } from "@/modules/alerts/config";
import { getCredits } from "@/modules/credits/data";
import { listDistricts } from "@/modules/districts/data";
import { getOwnNeeds } from "@/modules/needs/data";
import { StartNeeds } from "@/modules/needs/start-needs";
import { getSavedHomeIds } from "@/modules/saved-homes/data";
import { WithSavedHomes } from "@/modules/saved-homes/with-saved-homes";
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
  const [account, savedIds] = user
    ? await Promise.all([accountData(user.id), getSavedHomeIds(user.id)])
    : [];
  if (account?.needs.status === "unreadable") redirect("/necesidades");

  return (
    <main className="group flex min-h-[calc(100dvh-4rem)] flex-1 flex-col">
      <div className="relative h-[11.875rem] shrink-0 overflow-hidden max-md:group-has-[[data-conversation]]:h-0 md:h-60 md:group-has-[[data-conversation]]:h-25 group-has-[[data-returning]]:h-0!">
        <StartFloor className="block size-full group-has-[[data-returning]]:hidden" />
        <div className="pointer-events-none absolute inset-x-0 -bottom-px mx-auto w-full max-w-[57.75rem] group-has-[[data-conversation]]:sr-only group-has-[[data-returning]]:sr-only">
          <h1 className="pointer-events-auto w-fit max-w-[18.75rem] rounded-tr-card bg-background pt-3 pr-4.5 pb-[calc(0.375rem+1px)] pl-5 text-2xl leading-[1.05] md:max-w-none md:rounded-t-card md:pt-4 md:pr-7 md:pb-[calc(0.5rem+1px)] md:pl-8 md:text-4xl">
            Encuentra el depa que encaja contigo.
          </h1>
        </div>
      </div>
      <WithSavedHomes accountIds={savedIds} districts={districts}>
        <StartNeeds
          key={user?.id}
          account={account}
          alerts={alertsConfig().enabled}
          districts={districts}
          explain={explainShortlistAction}
          maxTextLength={readingConfig().maxTextLength}
        />
      </WithSavedHomes>
    </main>
  );
}
