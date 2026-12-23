export type PaidResult = { request: string; entryId: string };

export type Coverage = {
  entryId: string | undefined;
  freeRefinements: number;
};

export function coverage(
  paidNewestFirst: PaidResult[],
  request: string | undefined,
  refinementsPerCredit: number,
): Coverage {
  const latest = paidNewestFirst[0]?.entryId;
  const results = paidNewestFirst.filter(
    ({ entryId }) => entryId === latest,
  ).length;
  const freeRefinements = latest
    ? Math.max(0, refinementsPerCredit + 1 - results)
    : 0;
  const same = paidNewestFirst.find((result) => result.request === request);
  return {
    entryId: same?.entryId ?? (freeRefinements > 0 ? latest : undefined),
    freeRefinements,
  };
}
