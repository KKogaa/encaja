import "server-only";
import {
  readHomeAdverts,
  type HomeAdvert,
} from "@/modules/extracto-homes/adverts";
import type { Advert, SharedSource } from "@/modules/listings/schema";
import { codeOfId } from "@/modules/shared-listings/current-ids";
import { matchConfig } from "./match-config";
import type { SaleShortlistResult } from "./sale-schema";
import type { ShortlistResult } from "./schema";

type Listed = { id?: string; source: SharedSource };

type AddAdverts = <Home extends Listed>(home: Home) => Home;

function linkedCode({ id = "", source }: Listed): string | undefined {
  return source.url ? codeOfId(id) : undefined;
}

function listOf(
  read: HomeAdvert[],
  leadUrl: string | null,
): Advert[] | undefined {
  const adverts = [...new Map(read.map((each) => [each.url, each])).values()];
  if (adverts.length < 2) return undefined;
  const prices = new Set(
    adverts.flatMap(({ price }) =>
      price ? [`${price.amount} ${price.currency}`] : [],
    ),
  );
  const differ = prices.size > 1;
  return adverts
    .toSorted((a, b) => Number(b.url === leadUrl) - Number(a.url === leadUrl))
    .map(({ site, url, price }) => ({
      site,
      url,
      ...(differ && price && { price }),
    }));
}

export async function advertsFor(homes: Listed[]): Promise<AddAdverts> {
  const codes = new Set(homes.flatMap((home) => linkedCode(home) ?? []));
  const read = await readHomeAdverts(
    [...codes].slice(0, matchConfig.homesPerAdvertRead),
  );
  const byCode = Map.groupBy(read, ({ code }) => code);
  return (home) => {
    const code = linkedCode(home) ?? "";
    const adverts = listOf(byCode.get(code) ?? [], home.source.url);
    return adverts ? { ...home, source: { ...home.source, adverts } } : home;
  };
}

export async function matchesWithAdverts<
  Found extends { listing: Listed },
  Group extends { matches: Found[] },
>(groups: Group[]): Promise<Group[]> {
  const addAdverts = await advertsFor(
    groups.flatMap(({ matches }) => matches.map(({ listing }) => listing)),
  );
  return groups.map((group) => ({
    ...group,
    matches: group.matches.map((match) => ({
      ...match,
      listing: addAdverts(match.listing),
    })),
  }));
}

export async function salesWithAdverts(
  sales: SaleShortlistResult,
): Promise<SaleShortlistResult> {
  if (sales.result.status !== "ranked") return sales;
  const [result] = await matchesWithAdverts([sales.result]);
  return { ...sales, result: result! };
}

export async function shortlistWithAdverts(
  shortlist: ShortlistResult,
): Promise<ShortlistResult> {
  if (shortlist.result.status !== "ranked") return shortlist;
  const [result] = await matchesWithAdverts([shortlist.result]);
  return { ...shortlist, result: result! };
}
