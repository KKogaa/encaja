import type { Priority } from "@/modules/needs/schema";

type Checked = { checks: { priority: Priority; outcome: string }[] };

export function meetsEveryMust({ checks }: Checked): boolean {
  const musts = checks.filter(({ priority }) => priority === "must");
  return musts.length > 0 && musts.every(({ outcome }) => outcome === "met");
}
