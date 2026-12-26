import type { Needs } from "@/modules/needs/schema";
import { needKeySchema } from "@/modules/shortlist/schema";

export function needsGap(needs: Needs): string | undefined {
  const hasMust = needKeySchema.options.some(
    (need) => needs[need]?.priority === "must",
  );
  return hasMust
    ? undefined
    : "Marca algo como obligatorio para recibir alertas.";
}
