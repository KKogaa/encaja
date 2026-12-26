import type { District } from "./schema";

function comparable(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function districtFinder(covered: District[]) {
  const byName = new Map(
    covered.map((district) => [comparable(district.name), district]),
  );
  return (name: string) => byName.get(comparable(name));
}

export function officialNamer(covered: District[]) {
  const findDistrict = districtFinder(covered);
  return (name: string): string => findDistrict(name)?.name ?? name;
}
