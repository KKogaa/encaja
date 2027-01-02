import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getActiveExtractoProjects } from "@/modules/extracto-homes/projects";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { extractoProjectsSourceId } from "@/modules/shared-listings/schema";
import { projectsWithPhotos } from "./home-photos";
import { matchProjects, type ProjectList } from "./project-matches";

export type ProjectSelection =
  | { status: "off" }
  | { status: "unavailable" }
  | ({ status: "read" } & ProjectList);

export async function searchProjects(
  needs: PurchaseNeeds,
): Promise<ProjectSelection> {
  const read = await getActiveExtractoProjects();
  if (read.status !== "read") return read;
  const [districts, rate] = await Promise.all([
    listDistricts(),
    latestExchangeRate(),
  ]);
  const projects = read.projects.map(({ code, facts, url, lastSeenAt }) => ({
    id: `${extractoProjectsSourceId}/${code}`,
    facts,
    url,
    sharedBy: read.sourceName,
    lastSeenAt,
  }));
  const list = matchProjects({ needs, projects, districts, rate });
  return {
    status: "read",
    ...list,
    matches: await projectsWithPhotos(list.matches),
  };
}
