import { comparable } from "@/modules/districts/find-district";
import { matchConfig } from "./match-config";
import type { Coordinates } from "./schema";

export type MapPlace = { url: string; approximate: boolean };

function withDistrict(address: string, district: string | null): string {
  const query = address.replace(/\s+/g, " ").trim();
  if (district === null) return query;
  const name = comparable(district);
  const named = address
    .split(/[,\n]/)
    .some((part) => comparable(part) === name);
  return named ? query : `${query}, ${district}`;
}

function search(query: string, approximate: boolean): MapPlace {
  const params = new URLSearchParams({ api: "1", query });
  return { url: `${matchConfig.mapSearchUrl}${params}`, approximate };
}

export function mapPlace({
  address,
  district,
  coordinates,
}: {
  address?: string | null;
  district: string | null;
  coordinates?: Coordinates;
}): MapPlace | undefined {
  if (coordinates && (!coordinates.approximate || !address)) {
    const { latitude, longitude, approximate } = coordinates;
    return search(`${latitude},${longitude}`, approximate);
  }
  if (!address) return undefined;
  return search(withDistrict(address, district), false);
}

type Located = { district: string | null };

export function rentalMapPlace({
  address,
  facts,
  coordinates,
}: {
  address?: string;
  facts: Located;
  coordinates?: Coordinates;
}) {
  return mapPlace({ address, district: facts.district, coordinates });
}

export function saleMapPlace({
  facts,
  coordinates,
}: {
  facts: Located & { address?: string | null };
  coordinates?: Coordinates;
}) {
  return mapPlace({
    address: facts.address,
    district: facts.district,
    coordinates,
  });
}
