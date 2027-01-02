import "server-only";
import { photoCredits } from "@/modules/extracto-homes/config";
import { projectSegment } from "@/modules/extracto-homes/photo-segment";
import type { HomePhoto } from "@/modules/extracto-homes/photos";
import {
  getExtractoPhotos,
  getExtractoProjectPhotos,
} from "@/modules/shared-listings/data";
import { extractoProjectsSourceId } from "@/modules/shared-listings/schema";
import { advertsFor } from "./home-adverts";
import { matchConfig } from "./match-config";
import type { ProjectMatch } from "./project-matches";
import {
  homePhotosSchema,
  type HomePhotos,
  type Match,
  type RankedListing,
  type ShortlistResult,
} from "./schema";
import { extractoCode } from "./shared-home";

type AddPhotos = <Home extends RankedListing>(home: Home) => Home;

const addNothing: AddPhotos = (home) => home;

function shownPhotos(
  photos: HomePhoto[],
  credits: Map<string, string>,
  segment: string,
): HomePhotos | undefined {
  const addresses = [
    ...new Set(photos.map(({ id }) => `/fotos/${segment}/${id}`)),
  ].slice(0, matchConfig.photosPerHome);
  const [first, ...rest] = addresses;
  const sites = new Set(
    photos.flatMap(
      ({ url }) => credits.get(URL.parse(url)?.hostname ?? "") ?? [],
    ),
  );
  return homePhotosSchema.safeParse({
    first,
    total: addresses.length,
    ...(rest.length && { rest }),
    ...(sites.size && { site: [...sites].join(", ") }),
  }).data;
}

async function photosFor(homes: RankedListing[]): Promise<AddPhotos> {
  const codes = new Set(homes.flatMap(({ id }) => extractoCode(id) ?? []));
  if (codes.size === 0) return addNothing;
  const credits = photoCredits();
  const read = await getExtractoPhotos(
    [...codes].slice(0, matchConfig.homesPerPhotoRead),
  );
  if (read.status !== "read") return addNothing;
  const byCode = Map.groupBy(read.photos, ({ code }) => code);
  return (home) => {
    const code = extractoCode(home.id) ?? "";
    const photos = shownPhotos(byCode.get(code) ?? [], credits, code);
    return photos ? { ...home, photos } : home;
  };
}

export async function extrasFor(homes: RankedListing[]): Promise<AddPhotos> {
  const [addPhotos, addAdverts] = await Promise.all([
    photosFor(homes),
    advertsFor(homes),
  ]);
  return (home) => addAdverts(addPhotos(home));
}

export async function projectsWithPhotos<
  Match extends Pick<ProjectMatch, "project">,
>(matches: Match[]): Promise<Match[]> {
  if (matches.length === 0) return matches;
  const prefix = `${extractoProjectsSourceId}/`;
  const codeOf = ({ project }: Match) => project.id.slice(prefix.length);
  const credits = photoCredits();
  const read = await getExtractoProjectPhotos(matches.map(codeOf));
  if (read.status !== "read") return matches;
  const byCode = Map.groupBy(read.photos, ({ code }) => code);
  return matches.map((match) => {
    const code = codeOf(match);
    const segment = projectSegment(code);
    if (!segment) return match;
    const photos = shownPhotos(byCode.get(code) ?? [], credits, segment);
    return photos ? { ...match, project: { ...match.project, photos } } : match;
  });
}

export async function matchesWithExtras<Group extends { matches: Match[] }>(
  groups: Group[],
): Promise<Group[]> {
  const listings = groups.flatMap(({ matches }) =>
    matches.map(({ listing }) => listing),
  );
  const addExtras = await extrasFor(listings);
  return groups.map((group) => ({
    ...group,
    matches: group.matches.map((match) => ({
      ...match,
      listing: addExtras(match.listing),
    })),
  }));
}

export async function shortlistWithExtras(
  shortlist: ShortlistResult,
): Promise<ShortlistResult> {
  if (shortlist.result.status !== "ranked") return shortlist;
  const [result] = await matchesWithExtras([shortlist.result]);
  return { ...shortlist, result: result! };
}
