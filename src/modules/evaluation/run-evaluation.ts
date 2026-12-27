import { listDistricts } from "@/modules/districts/data";
import { readPastedText } from "@/modules/listings/read-pasted-text";
import type { Listing } from "@/modules/listings/schema";
import { readDescription } from "@/modules/needs/read-description";
import { toPurchaseDraft } from "@/modules/needs/operation";
import {
  isPurchase,
  operationOf,
  searchNeedsSchema,
  type Needs,
  type SearchNeeds,
} from "@/modules/needs/schema";
import { byImportance } from "@/modules/shortlist/explain-match";
import { explainShortlist } from "@/modules/shortlist/explain-shortlist";
import { rankListings } from "@/modules/shortlist/rank-listings";
import type { Match } from "@/modules/shortlist/schema";
import type { Ai } from "./ai";
import { inventedFields, unsupportedClaims } from "./check";
import type { PurchaseCase, TestCase } from "./test-set/cases";
import type { TestListing } from "./test-set/listings";

export type TestSet = {
  cases: TestCase[];
  purchaseCases: PurchaseCase[];
  listings: TestListing[];
  rate: { date: string; solesPerDollar: number };
};

export type FailureKind =
  "invented" | "must_have" | "top_3" | "not_read" | "no_question";

export type Failure = { kind: FailureKind; where: string; detail: string };

export type Explained = {
  caseId: string;
  listingId: string;
  sentences: string[];
  formOrder: string[];
  modelOrder: string[];
};

export type Evaluation = {
  failures: Failure[];
  top3: { hits: number; of: number };
  explained: Explained[];
};

type Read = { listing?: Listing; failures: Failure[] };

function failure(kind: FailureKind, where: string, detail: string): Failure {
  return { kind, where, detail };
}

async function readListing(
  { id, text, facts }: TestListing,
  ai: Ai,
): Promise<Read> {
  const reading = await ai({ kind: "listings", id }, () =>
    readPastedText(text),
  );
  if (reading.status !== "read")
    return { failures: [failure("not_read", id, reading.status)] };
  const failures = inventedFields(reading.listing.facts, facts).map((field) =>
    failure("invented", id, field),
  );
  return { listing: reading.listing, failures };
}

type Request = Pick<TestCase, "id" | "request" | "followUp"> & {
  needs: SearchNeeds;
};

async function readNeeds({ id, request, followUp, needs }: Request, ai: Ai) {
  const first = await ai({ kind: "requests", id, turn: 0 }, () =>
    readDescription({ text: request }),
  );
  const asked = first.status === "question";
  const reading = asked
    ? await ai({ kind: "requests", id, turn: 1 }, () =>
        readDescription({
          text: request,
          followUp: {
            question: first.question,
            answer: followUp?.answer ?? "No sé.",
          },
        }),
      )
    : first;
  const failures =
    asked === Boolean(followUp)
      ? []
      : [failure("no_question", id, asked ? "asked" : "did not ask")];
  if (reading.status !== "read")
    return {
      failures: [...failures, failure("not_read", id, reading.status)],
    };
  const buys = isPurchase(needs);
  const read = buys ? toPurchaseDraft(reading).draft : reading.draft;
  const draft = searchNeedsSchema.safeParse(read);
  const invented = inventedFields(read, needs).map((field) =>
    failure("invented", id, field),
  );
  const operation = reading.operation ?? "rent";
  return {
    needs: draft.data,
    failures: [
      ...failures,
      ...invented,
      ...(operation === operationOf(needs)
        ? []
        : [failure("not_read", id, `operation: ${operation}`)]),
      ...(draft.success ? [] : [failure("not_read", id, "needs incomplete")]),
    ],
  };
}

function shownSentences({ explanation }: Match): string[] {
  const { unknowns, tradeoffs, reasons } = explanation;
  return [...reasons, ...tradeoffs, ...unknowns].map(({ text }) => text);
}

function hasChoice({ reasons, tradeoffs }: Match["explanation"]): boolean {
  return reasons.length > 1 || tradeoffs.length > 1;
}

function order({ explanation }: Match): string[] {
  return [
    ...explanation.reasons.map(({ need }) => need),
    ...explanation.tradeoffs.map(({ need }) => need),
  ];
}

async function shortlist(
  testCase: TestCase,
  needs: Needs,
  testSet: TestSet,
  read: Map<string, Listing>,
  ai: Ai,
) {
  const districts = await listDistricts();
  const listings = testCase.listings.flatMap((id) => {
    const listing = read.get(id);
    return listing ? [{ ...listing, id }] : [];
  });
  const { result } = rankListings({
    needs,
    listings,
    districts,
    rate: testSet.rate,
  });
  if (result.status !== "ranked") return { homes: [], answered: true };
  let answered = true;
  const importance = await ai(
    { kind: "explanations", id: testCase.id },
    async () => {
      const explanations = result.matches.map((match) => match.explanation);
      const ordered = await explainShortlist(explanations);
      answered = ordered.length > 0 || !explanations.some(hasChoice);
      return ordered;
    },
  );
  const homes = result.matches.map((match, position) => ({
    id: match.listing.id ?? "",
    formOrder: order(match),
    match: {
      ...match,
      explanation: byImportance(
        match.explanation,
        importance.find(({ rank }) => rank === position + 1),
      ),
    },
  }));
  return { homes, answered };
}

async function evaluateCase(
  testCase: TestCase,
  testSet: TestSet,
  read: Map<string, Listing>,
  ai: Ai,
) {
  const { id, best, breaks } = testCase;
  const reading = await readNeeds(testCase, ai);
  const { homes: shown, answered } =
    reading.needs && !isPurchase(reading.needs)
      ? await shortlist(testCase, reading.needs, testSet, read, ai)
      : { homes: [], answered: true };
  const unexplained = answered
    ? []
    : [failure("not_read", id, "explanations not ordered")];
  const truth = new Map(testSet.listings.map((item) => [item.id, item.facts]));

  const violations = shown
    .filter((home) => breaks.includes(home.id))
    .map((home) => failure("must_have", id, home.id));
  const claims = shown.flatMap(({ id: listingId, match }) =>
    unsupportedClaims(
      [...match.explanation.reasons, ...match.explanation.tradeoffs],
      truth.get(listingId)!,
      testCase.needs,
    ).map((need) =>
      failure("invented", id, `explanation of ${listingId}: ${need}`),
    ),
  );
  const hit = shown.slice(0, 3).some((home) => home.id === best);
  const miss = best && !hit ? [failure("top_3", id, best)] : [];

  return {
    failures: [
      ...reading.failures,
      ...unexplained,
      ...violations,
      ...claims,
      ...miss,
    ],
    hit,
    explained: shown.map((home) => ({
      caseId: id,
      listingId: home.id,
      sentences: shownSentences(home.match),
      formOrder: home.formOrder,
      modelOrder: order(home.match),
    })),
  };
}

async function readListings(listings: TestListing[], ai: Ai) {
  const read = new Map<string, Listing>();
  const failures: Failure[] = [];
  // One call at a time: the replay swaps the global fetch for each.
  for (const item of listings) {
    const result = await readListing(item, ai);
    if (result.listing) read.set(item.id, result.listing);
    failures.push(...result.failures);
  }
  return { read, failures };
}

export async function runEvaluation(
  testSet: TestSet,
  ai: Ai,
): Promise<Evaluation> {
  const { read, failures } = await readListings(testSet.listings, ai);
  const explained: Explained[] = [];
  let hits = 0;
  for (const testCase of testSet.cases) {
    const result = await evaluateCase(testCase, testSet, read, ai);
    failures.push(...result.failures);
    explained.push(...result.explained);
    hits += Number(result.hit);
  }
  for (const purchaseCase of testSet.purchaseCases)
    failures.push(...(await readNeeds(purchaseCase, ai)).failures);
  const of = testSet.cases.filter(({ best }) => best !== null).length;
  return { failures, top3: { hits, of }, explained };
}
