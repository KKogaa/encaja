import "server-only";
import { z } from "zod";

const setting = z
  .string()
  .optional()
  .transform((value) => value || null);

const environment = z.object({
  EXTRACTO_DATABASE_URL: setting,
  EXTRACTO_DATABASE_TOKEN: setting,
  EXTRACTO_TIMEOUT_MS: z.coerce.number().int().positive().catch(5_000),
});

export function extractoConfig() {
  const env = environment.parse(process.env);
  const url = env.EXTRACTO_DATABASE_URL;
  const authToken = env.EXTRACTO_DATABASE_TOKEN;
  if (url && authToken)
    return { url, authToken, timeoutMs: env.EXTRACTO_TIMEOUT_MS };
  if (!url && !authToken) return null;
  const missing = url ? "EXTRACTO_DATABASE_TOKEN" : "EXTRACTO_DATABASE_URL";
  throw new Error(`${missing} is not set`);
}

const hostName =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const siteList = z.array(
  z.union([
    z.tuple([z.string().regex(hostName)]),
    z.tuple([z.string().regex(hostName), z.string().trim().min(1).max(60)]),
  ]),
);

function photoSites(): [host: string, credit?: string][] {
  const setting = process.env.EXTRACTO_PHOTO_HOSTS;
  if (!setting) return [];
  const entries = setting.split(",").map((entry) => entry.trim().split("="));
  const sites = siteList.safeParse(entries);
  if (sites.success) return sites.data;
  console.error("EXTRACTO_PHOTO_HOSTS is not valid");
  return [];
}

export function photoHosts(): string[] {
  return photoSites().map(([host]) => host);
}

export function photoCredits(): Map<string, string> {
  return new Map(
    photoSites().flatMap(([host, credit]) =>
      credit ? [[host, credit] as const] : [],
    ),
  );
}

const phoneBytes = 60_000;

export const photoRules = {
  viewTimeMs: 1_000,
  siteTimeMs: 5_000,
  siteBytes: 5_000_000,
  sidePixels: 8_192,
  totalPixels: 40_000_000,
  qualities: [70, 50, 30],
  sizes: new Map([
    ["320", { width: 320, bytes: phoneBytes }],
    ["640", { width: 640, bytes: phoneBytes }],
    ["960", { width: 960, bytes: 150_000 }],
  ]),
  cacheSeconds: { photo: 43_200, refused: 3_600, busy: 60 },
  browserSeconds: 3_600,
};
