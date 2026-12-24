import { TextLink } from "@/components/link";
import "server-only";
import { alertsConfig } from "./config";
import { getLatestDigest } from "./data";
import { alertsLinkText } from "./labels";

export async function AlertsLink({ ownerId }: { ownerId: string }) {
  if (!alertsConfig().enabled) return null;
  return (
    <p>
      <TextLink href="/alertas" layout="standalone">
        {alertsLinkText(await getLatestDigest(ownerId))}
      </TextLink>
    </p>
  );
}
