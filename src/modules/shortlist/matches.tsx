"use client";

import { useEffect, useState } from "react";
import type { Currency } from "@/modules/needs/schema";
import type { Visit, Visits } from "@/modules/visits/schema";
import { VisitQuestion } from "@/modules/visits/visit-question";
import { movement } from "./compare-shortlists";
import { byImportance } from "./explain-match";
import { MatchItem } from "./match-item";
import type { Explanation, Importance, Match, RankedListing } from "./schema";

export type Explain = (explanations: Explanation[]) => Promise<Importance[]>;

export type Answers = {
  saved: Visits;
  save: (listingId: string, visit: Visit) => Promise<void>;
};

export function useImportance(
  matches: Match[],
  explain: Explain,
): Importance[] | undefined {
  const request = JSON.stringify(matches.map(({ explanation }) => explanation));
  // A saved answer refreshes the page, which hands over a new function: don't ask the AI again.
  const [ask] = useState(() => explain);
  const [answer, setAnswer] = useState<{
    request: string;
    homes: Importance[];
  }>();
  useEffect(() => {
    let current = true;
    function keep(homes: Importance[]) {
      if (current) setAnswer({ request, homes });
    }
    ask(JSON.parse(request)).then(keep, () => keep([]));
    return () => {
      current = false;
    };
  }, [request, ask]);
  return answer?.request === request ? answer.homes : undefined;
}

export function Question({
  listing: { id, sharedBy },
  answers,
}: {
  listing: RankedListing;
  answers?: Answers;
}) {
  if (!answers || id === undefined || sharedBy !== undefined) return null;
  return (
    <VisitQuestion
      saved={answers.saved[id]}
      save={(visit) => answers.save(id, visit)}
    />
  );
}

export function Matches({
  matches,
  previous,
  currency,
  explain,
  answers,
}: {
  matches: Match[];
  previous?: Match[] | undefined;
  currency: Currency;
  explain: Explain;
  answers?: Answers;
}) {
  const importance = useImportance(matches, explain);
  return (
    <ol className="space-y-2.5 md:space-y-3">
      {matches.map((match, position) => (
        <MatchItem
          key={match.listing.id}
          number={position + 1}
          question={<Question listing={match.listing} answers={answers} />}
          match={{
            ...match,
            explanation: byImportance(
              match.explanation,
              importance?.find(({ rank }) => rank === position + 1),
            ),
          }}
          currency={currency}
          explaining={importance === undefined}
          moved={previous && movement(previous, match, position)}
        />
      ))}
    </ol>
  );
}
