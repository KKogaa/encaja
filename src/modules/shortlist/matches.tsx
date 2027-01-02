"use client";

import { useEffect, useState } from "react";
import type { Currency, Needs } from "@/modules/needs/schema";
import type { Visit, Visits } from "@/modules/visits/schema";
import { VisitQuestion } from "@/modules/visits/visit-question";
import { movement } from "./compare-shortlists";
import { byImportance } from "./explain-match";
import { HomeList } from "./home-list";
import { MatchItem } from "./match-item";
import { rankReasons } from "./rank-reason";
import {
  maxMatches,
  type Explanation,
  type Importance,
  type Match,
  type RankedListing,
} from "./schema";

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
  openReasons = false,
  askedKind,
  paid,
}: {
  matches: Match[];
  previous?: Match[] | undefined;
  currency: Currency;
  explain: Explain;
  answers?: Answers;
  openReasons?: boolean;
  askedKind?: Needs["homeKind"];
  paid?: boolean;
}) {
  const importance = useImportance(matches.slice(0, maxMatches), explain);
  const places = openReasons && matches.length > 1 ? rankReasons(matches) : [];
  return (
    <HomeList
      paid={paid}
      ids={matches.map(({ listing }) => listing.id ?? "")}
      cards={matches.map((match, position) => {
        const first = position < maxMatches;
        return (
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
            explaining={first && importance === undefined}
            moved={previous && movement(previous, match, position)}
            openReasons={openReasons && first}
            place={places[position]}
            askedKind={askedKind}
          />
        );
      })}
    />
  );
}
