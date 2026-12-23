import type { Match } from "@/modules/shortlist/schema";

export function meetsEveryMust({ checks }: Match): boolean {
  const musts = checks.filter(({ priority }) => priority === "must");
  return musts.length > 0 && musts.every(({ outcome }) => outcome === "met");
}
