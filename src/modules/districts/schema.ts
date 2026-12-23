import { z } from "zod";

export const districtSchema = z.object({
  slug: z.string(),
  name: z.string(),
});

export const districtsResponseSchema = z.object({
  districts: z.array(districtSchema),
});

export type District = z.infer<typeof districtSchema>;
export type DistrictsResponse = z.infer<typeof districtsResponseSchema>;
