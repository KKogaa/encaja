import "server-only";
import { officialNamer } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { getActiveExtractoProjects } from "@/modules/extracto-homes/projects";
import { getActiveExtractoSales } from "@/modules/extracto-homes/sales";
import {
  extractoProjectsSourceId,
  extractoSalesSourceId,
} from "@/modules/shared-listings/schema";
import { getSharedHomesByIds } from "@/modules/shared-listings/data";
import { saleHome } from "@/modules/shortlist/own-sales";
import { sharedHome } from "@/modules/shortlist/shared-home";
import { kindOfFacts, type LiveHome } from "./schema";

/** An id in neither is no longer published, or its permission ended. */
export type Published = {
  live: Map<string, LiveHome>;
  notLoaded: Set<string>;
};

type Named = (name: string) => string;
type Read = { live: [string, LiveHome][]; notLoaded: string[] };

const nothing: Read = { live: [], notLoaded: [] };
const salesPrefix = `${extractoSalesSourceId}/`;
const projectsPrefix = `${extractoProjectsSourceId}/`;

function withOfficialDistrict<Facts extends { district: string | null }>(
  facts: Facts,
  named: Named,
): Facts {
  return {
    ...facts,
    district: facts.district === null ? null : named(facts.district),
  };
}

async function readRentals(ids: string[]): Promise<Read> {
  if (ids.length === 0) return nothing;
  const read = await getSharedHomesByIds({ use: "free", ids });
  return {
    live: read.listings.map((listing) => {
      const home = sharedHome(listing);
      return [
        `${listing.sourceId}/${listing.code}`,
        { kind: kindOfFacts(home.facts), home },
      ];
    }),
    notLoaded: [...read.unavailableIds, ...read.invalidIds],
  };
}

async function readSales(ids: string[], named: Named): Promise<Read> {
  if (ids.length === 0) return nothing;
  const read = await getActiveExtractoSales({
    use: "free",
    codes: ids.map((id) => id.slice(salesPrefix.length)),
  });
  if (read.salesUnavailable || read.notConnected)
    return { live: [], notLoaded: ids };
  const { source } = read;
  if (!source) return nothing;
  return {
    live: read.homes.map((each) => {
      const home = saleHome(each, source.name);
      const facts = withOfficialDistrict(home.facts, named);
      return [home.id, { kind: "sale", home: { ...home, facts } }];
    }),
    notLoaded: (read.invalidCodes ?? []).map((code) => salesPrefix + code),
  };
}

async function readProjects(ids: string[], named: Named): Promise<Read> {
  if (ids.length === 0) return nothing;
  const read = await getActiveExtractoProjects(
    ids.map((id) => id.slice(projectsPrefix.length)),
  );
  if (read.status === "unavailable") return { live: [], notLoaded: ids };
  if (read.status === "off")
    return read.notConnected ? { live: [], notLoaded: ids } : nothing;
  return {
    live: read.projects.map(({ code, facts, url, lastSeenAt }) => {
      const id = projectsPrefix + code;
      const home = {
        id,
        facts: withOfficialDistrict(facts, named),
        url,
        sharedBy: read.sourceName,
        lastSeenAt,
      };
      return [id, { kind: "project", home }];
    }),
    notLoaded: (read.invalidCodes ?? []).map((code) => projectsPrefix + code),
  };
}

export async function readPublished(
  ids: string[],
  districts: District[],
): Promise<Published> {
  const named = officialNamer(districts);
  const sales = ids.filter((id) => id.startsWith(salesPrefix));
  const projects = ids.filter((id) => id.startsWith(projectsPrefix));
  const rentals = ids.filter(
    (id) => !id.startsWith(salesPrefix) && !id.startsWith(projectsPrefix),
  );
  const reads = await Promise.all([
    readRentals(rentals),
    readSales(sales, named),
    readProjects(projects, named),
  ]);
  return {
    live: new Map(reads.flatMap((read) => read.live)),
    notLoaded: new Set(reads.flatMap((read) => read.notLoaded)),
  };
}
