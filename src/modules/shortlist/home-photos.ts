import "server-only";
import { photoCredits } from "@/modules/extracto-homes/config";
import type { HomePhoto } from "@/modules/extracto-homes/photos";
import { getExtractoPhotos } from "@/modules/shared-listings/data";
import { matchConfig } from "./match-config";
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
): HomePhotos | undefined {
  const addresses = [
    ...new Set(photos.map(({ code, id }) => `/fotos/${code}/${id}`)),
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

export async function photosFor(homes: RankedListing[]): Promise<AddPhotos> {
  const codes = new Set(homes.flatMap(({ id }) => extractoCode(id) ?? []));
  const credits = photoCredits();
  if (codes.size === 0) return addNothing;
  const read = await getExtractoPhotos(
    [...codes].slice(0, matchConfig.homesPerPhotoRead),
  );
  if (read.status !== "read") return addNothing;
  const byCode = Map.groupBy(read.photos, ({ code }) => code);
  return (home) => {
    const photos = shownPhotos(
      byCode.get(extractoCode(home.id) ?? "") ?? [],
      credits,
    );
    return photos ? { ...home, photos } : home;
  };
}

export async function matchesWithPhotos<Group extends { matches: Match[] }>(
  groups: Group[],
): Promise<Group[]> {
  const listings = groups.flatMap(({ matches }) =>
    matches.map(({ listing }) => listing),
  );
  const addPhotos = await photosFor(listings);
  return groups.map((group) => ({
    ...group,
    matches: group.matches.map((match) => ({
      ...match,
      listing: addPhotos(match.listing),
    })),
  }));
}

export async function shortlistWithPhotos(
  shortlist: ShortlistResult,
): Promise<ShortlistResult> {
  if (shortlist.result.status !== "ranked") return shortlist;
  const [result] = await matchesWithPhotos([shortlist.result]);
  return { ...shortlist, result: result! };
}
