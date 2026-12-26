import { redirect } from "next/navigation";
import { connection } from "next/server";
import { StartFloor } from "@/components/start-floor";
import { CoveredDistricts } from "@/modules/districts/covered-districts";
import { listDistricts } from "@/modules/districts/data";
import { describeNeedsAction } from "@/modules/needs/actions";
import { getOwnNeeds } from "@/modules/needs/data";
import { StartNeeds } from "@/modules/needs/start-needs";
import { explainShortlistAction } from "@/modules/shortlist/actions";
import { readingConfig } from "@/server/ai/reading-config";
import { optionalUser } from "@/server/auth";

export default async function HomePage() {
  await connection();
  const [user, districts] = await Promise.all([
    optionalUser(),
    listDistricts(),
  ]);
  const stored = user ? await getOwnNeeds(user.id) : undefined;
  if (stored?.status === "unreadable") redirect("/necesidades");

  return (
    <main className="group flex flex-1 flex-col">
      <div className="flex flex-col md:grid md:min-h-140 md:flex-1 md:grid-cols-2 group-has-[[data-conversation]]:block group-has-[[data-conversation]]:md:flex group-has-[[data-conversation]]:md:min-h-0">
        <div className="relative h-40 shrink-0 md:order-2 md:h-auto group-has-[[data-conversation]]:hidden">
          <StartFloor className="absolute inset-0 size-full" />
        </div>
        <div className="space-y-4 px-5 pt-5 md:self-center md:py-10 md:pr-14 md:pl-16 group-has-[[data-conversation]]:space-y-0 group-has-[[data-conversation]]:p-0 group-has-[[data-conversation]]:md:self-auto group-has-[[data-conversation]]:md:p-0">
          <h1 className="text-[2.75rem] leading-none md:text-[clamp(3rem,7vw,4.5rem)] group-has-[[data-conversation]]:sr-only">
            Encuentra el depa que encaja contigo.
          </h1>
          <StartNeeds
            account={stored}
            districts={districts}
            explain={explainShortlistAction}
            reader={{
              read: describeNeedsAction,
              maxTextLength: readingConfig().maxTextLength,
            }}
          />
        </div>
      </div>
      <section className="space-y-2 px-5 pt-4.5 pb-7 md:flex md:items-baseline md:gap-8 md:space-y-0 md:px-16 md:pt-7 group-has-[[data-conversation]]:hidden">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-muted">
          Empezamos en estos distritos de Lima
        </h2>
        <CoveredDistricts />
      </section>
    </main>
  );
}
