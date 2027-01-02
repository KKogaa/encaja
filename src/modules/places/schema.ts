import { z } from "zod";

const pointSchema = z.tuple([
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
]);

const fewestPoints = { point: 1, lines: 2, areas: 4 };

const shapeSchema = z
  .strictObject({
    type: z.enum(["point", "lines", "areas"]),
    points: z.array(z.array(pointSchema)).min(1),
  })
  .refine(
    ({ type, points }) =>
      points.every((path) => path.length >= fewestPoints[type]),
    "A path of the shape has too few points",
  );

const placeSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1),
  kind: z.enum(["street", "zone", "station", "campus", "landmark"]),
  aliases: z.array(z.string().min(1)),
  districts: z.array(z.string().min(1)).min(1),
  reach: z.record(z.string(), z.number().int().min(0)),
  shape: shapeSchema,
});

const retiredSchema = z.record(z.string(), z.string().nullable());

export const placesFileSchema = z
  .strictObject({ places: z.array(placeSchema), retired: retiredSchema })
  .superRefine(({ places, retired }, context) => {
    const ids = new Set(places.map((place) => place.id));
    if (ids.size < places.length) {
      context.addIssue({ code: "custom", message: "Two places share an id" });
    }
    const reused = Object.keys(retired).filter((id) => ids.has(id));
    if (reused.length > 0) {
      context.addIssue({
        code: "custom",
        message: `Retired ids in use: ${reused.join(", ")}`,
      });
    }
    const lost = Object.values(retired).filter((id) => id && !ids.has(id));
    if (lost.length > 0) {
      context.addIssue({
        code: "custom",
        message: `Replacements that aren't places: ${lost.join(", ")}`,
      });
    }
  });

export const placesExtraSchema = z.strictObject({
  aliases: z.record(z.string(), z.array(z.string().min(1)).min(1)),
  zones: z.array(
    z.strictObject({
      name: z.string().min(1),
      aliases: z.array(z.string().min(1)),
      outline: z.array(pointSchema).min(3),
    }),
  ),
  skipped: z.array(z.string().min(1)),
  retired: retiredSchema,
});

export type Point = z.infer<typeof pointSchema>;
export type Shape = z.infer<typeof shapeSchema>;
export type Place = z.infer<typeof placeSchema>;
export type PlacesFile = z.infer<typeof placesFileSchema>;
export type PlacesExtra = z.infer<typeof placesExtraSchema>;
