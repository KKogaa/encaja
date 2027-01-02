import "server-only";
import { placeFinder } from "./find-place";
import placesFile from "./places-lima.json";
import { placesFileSchema } from "./schema";

export const { findPlace, placeById } = placeFinder(
  placesFileSchema.parse(placesFile),
);
