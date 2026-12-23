import "server-only";
import Link from "next/link";
import { alertsConfig } from "./config";
import { getLatestDigest } from "./data";
import { alertsLinkText } from "./labels";

export async function AlertsLink({ ownerId }: { ownerId: string }) {
  if (!alertsConfig().enabled) return null;
  return (
    <p>
      <Link href="/alertas" className="underline">
        {alertsLinkText(await getLatestDigest(ownerId))}
      </Link>
    </p>
  );
}
