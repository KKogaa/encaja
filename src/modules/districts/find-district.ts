import type { District } from "./schema";

const aliases: Record<string, string[]> = {
  ate: ["ate vitarte"],
  lima: ["lima cercado", "cercado de lima"],
  lurigancho: [
    "lurigancho chosica",
    "chosica lurigancho",
    "chosica (lurigancho)",
  ],
  "magdalena-del-mar": ["magdalena"],
  "santiago-de-surco": ["surco"],
};

export function comparable(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function matchesDistrict(district: District, query: string): boolean {
  const needle = comparable(query);
  if (!needle) return true;
  const names = [district.name, ...(aliases[district.slug] ?? [])];
  return names.some((name) => comparable(name).includes(needle));
}

export function districtFinder(covered: District[]) {
  const byName = new Map(
    covered.flatMap((district) => [
      [comparable(district.name), district] as const,
      ...(aliases[district.slug] ?? []).map(
        (alias) => [alias, district] as const,
      ),
    ]),
  );
  return (name: string) => byName.get(comparable(name));
}

export function officialNamer(covered: District[]) {
  const findDistrict = districtFinder(covered);
  return (name: string): string => findDistrict(name)?.name ?? name;
}
