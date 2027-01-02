import { featureLabels } from "@/modules/needs/labels";
import type { NeedKey } from "./schema";

export const needLabels: Record<NeedKey, string> = {
  budget: "Presupuesto",
  districts: "Distrito",
  near: "Cercanía",
  bedrooms: "Dormitorios",
  areaM2: "Área",
  ...featureLabels,
};
