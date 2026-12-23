import { featureLabels, features } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";

export function needsGap(needs: Needs): string | undefined {
  const unstated = features.filter(
    (feature) => needs[feature]?.priority === "must",
  );
  if (unstated.length > 0)
    return `Los avisos no dicen esto: ${unstated.map((feature) => featureLabels[feature]).join(", ")}. Mientras sea obligatorio, no habrá alertas.`;
  const hasMust = Object.values(needs).some(
    ({ priority }) => priority === "must",
  );
  return hasMust
    ? undefined
    : "Marca algo como obligatorio para recibir alertas.";
}
