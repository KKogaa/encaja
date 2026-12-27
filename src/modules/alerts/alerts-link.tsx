import "server-only";
import { PlaceRow } from "@/modules/account/place-row";
import { alertsConfig } from "./config";
import { getLatestDigest } from "./data";
import { alertsLinkText } from "./labels";

export async function AlertsLink({ ownerId }: { ownerId: string }) {
  if (!alertsConfig().enabled) return null;
  return (
    <PlaceRow
      place="alertas"
      href="/alertas"
      name="Alertas"
      detail={alertsLinkText(await getLatestDigest(ownerId))}
    />
  );
}
