import type { Needs } from "@/modules/needs/schema";

export function needsGap(needs: Needs): string | undefined {
  const hasMust = Object.values(needs).some(
    ({ priority }) => priority === "must",
  );
  return hasMust
    ? undefined
    : "Marca algo como obligatorio para recibir alertas.";
}
