import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { extractoConfig, photoRules } from "./config";
import { loggableKind, readView } from "./read-view";

const photoRow = z.object({
  code: z.string().min(1),
  position: z.int().positive(),
  url: z.string(),
  source: z.string().min(1),
});

const viewColumns = photoRow.keyof().options;

export type HomePhoto = z.infer<typeof photoRow> & { id: string };

export type HomePhotos =
  | { status: "off" }
  | { status: "unavailable" }
  | { status: "read"; photos: HomePhoto[] };

function photoId(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

function isOnAllowedHost(address: string, hosts: string[]): boolean {
  const url = URL.parse(address);
  return (
    url?.protocol === "https:" &&
    !url.port &&
    !url.username &&
    !url.password &&
    hosts.includes(url.hostname)
  );
}

function toPhotos(row: unknown, hosts: string[]): HomePhoto[] {
  const { success, data } = photoRow.safeParse(row);
  if (!success || !isOnAllowedHost(data.url, hosts)) return [];
  return [{ ...data, id: photoId(data.url) }];
}

function photosOf(codes: string[]) {
  const places = codes.map(() => "?").join(", ");
  return {
    sql: `SELECT ${viewColumns.join(", ")} FROM encaja_home_photos_v1 WHERE code IN (${places}) ORDER BY code, position`,
    args: codes,
  };
}

export async function readHomePhotos(
  codes: string[],
  hosts: string[],
): Promise<HomePhotos> {
  if (!codes.length) return { status: "read", photos: [] };
  try {
    const config = extractoConfig();
    if (!config) return { status: "off" };
    const rows = await readView(
      { ...config, timeoutMs: photoRules.viewTimeMs },
      photosOf(codes),
    );
    const photos = rows.flatMap((row) => toPhotos(row, hosts));
    const leftOut = rows.length - photos.length;
    if (leftOut > 0) console.warn(`Extracto photos left out: ${leftOut}`);
    return { status: "read", photos };
  } catch (error) {
    console.error(`Extracto photos unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
