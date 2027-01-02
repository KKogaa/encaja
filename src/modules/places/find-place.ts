import { comparable } from "@/modules/districts/find-district";
import { placesConfig } from "./places-config";
import type { Place, PlacesFile } from "./schema";

export type PlaceMatch =
  | { status: "found"; place: Place }
  | { status: "ambiguous"; places: Place[] }
  | { status: "not_found" };

type Name = { key: string; kind?: string; type?: string };
type NamedPlace = { place: Place; names: Name[] };

const nameTypes = placesConfig.nameTypes.map(({ kind, words }) => ({
  kind,
  type: words[0],
  start: new RegExp(`^(?:(?:el|la) )?(?:${words.join("|")}) (?:del? )?(?=.)`),
}));
const article = /^(?:el|la|los|las) (?=.)/;

function nameOf(text: string): Name {
  const words = comparable(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const found = nameTypes.find(({ start }) => start.test(words));
  return {
    key: (found ? words.replace(found.start, "") : words).replace(article, ""),
    kind: found?.kind,
    type: found?.type,
  };
}

function nextRow(
  row: number[],
  letter: string,
  word: string,
  deleted: number,
): number[] {
  return [...word].reduce(
    (built, other, index) => [
      ...built,
      Math.min(
        row[index + 1]! + 1,
        built[index]! + 1,
        row[index]! + (letter === other ? 0 : 1),
      ),
    ],
    [deleted],
  );
}

function editsBetween(from: string, to: string): number {
  const first = Array.from({ length: to.length + 1 }, (_, index) => index);
  return [...from].reduce(
    (row, letter, index) => nextRow(row, letter, to, index + 1),
    first,
  )[to.length]!;
}

const digitsOf = (key: string) => key.replace(/\D/g, "");

function isTypoOf(key: string, said: string): boolean {
  const allowed =
    placesConfig.typos.find(({ fromLetters }) => said.length >= fromLetters)
      ?.edits ?? 0;
  return (
    Math.abs(key.length - said.length) <= allowed &&
    digitsOf(key) === digitsOf(said) &&
    editsBetween(said, key) <= allowed
  );
}

const isNamed =
  (wanted: Name[], isSame = (key: string, said: string) => key === said) =>
  ({ place, names }: NamedPlace) =>
    wanted
      .filter(({ key, kind }) => key && (!kind || kind === place.kind))
      .some((said) => names.some(({ key }) => isSame(key, said.key)));

function prefer(
  places: NamedPlace[],
  isBetter: (named: NamedPlace) => boolean,
): NamedPlace[] {
  const better = places.filter(isBetter);
  return better.length > 0 ? better : places;
}

function toMatch(named: NamedPlace[]): PlaceMatch {
  const places = named.map(({ place }) => place);
  const [place] = places;
  if (!place) return { status: "not_found" };
  if (places.length > 1) return { status: "ambiguous", places };
  return { status: "found", place };
}

export function placeFinder({ places, retired }: PlacesFile) {
  const named = places.map((place) => ({
    place,
    names: [place.name, ...place.aliases].map(nameOf),
  }));
  const byId = new Map(places.map((place) => [place.id, place]));

  return {
    findPlace(
      said: string,
      officialNames: string[],
      districtSlug?: string,
    ): PlaceMatch {
      const asked = nameOf(said);
      const within = named.filter(
        ({ place }) => !districtSlug || districtSlug in place.reach,
      );
      const isSameName = ({ key, type }: Name) =>
        key === asked.key && type === asked.type;
      const matching = (isMatch: (named: NamedPlace) => boolean) =>
        toMatch(
          [
            ({ place }: NamedPlace) =>
              !!districtSlug && place.districts.includes(districtSlug),
            ({ names }: NamedPlace) => names.some(isSameName),
            ({ names }: NamedPlace) => !!asked.type && isSameName(names[0]!),
          ].reduce(prefer, within.filter(isMatch)),
        );

      const spoken = matching(isNamed([asked]));
      if (spoken.status === "found") return spoken;
      const suggested = matching(
        isNamed([asked, ...officialNames.map(nameOf)]),
      );
      if (suggested.status !== "not_found") return suggested;
      const similar = matching(isNamed([asked], isTypoOf));
      return similar.status === "found" ? similar : { status: "not_found" };
    },

    placeById(id: string): Place | undefined {
      return byId.get(retired[id] ?? id);
    },
  };
}
