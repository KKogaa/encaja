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

export const positionRules = {
  recheckColumnsMs: 10 * 60_000,
  peru: { south: -18.4, north: -0.01, west: -81.4, east: -68.6 },
};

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

const copiesEnvironment = z.object({
  EXTRACTO_COPIES_ENDPOINT: z
    .string()
    .startsWith("https://")
    .refine((address) => hostName.test(address.slice("https://".length))),
  EXTRACTO_COPIES_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  EXTRACTO_COPIES_ACCESS_KEY_ID: z.string().regex(/^\S+$/),
  EXTRACTO_COPIES_SECRET_ACCESS_KEY: z.string().regex(/^\S+$/),
});

export type PhotoCopies = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export function photoCopiesConfig(): PhotoCopies | null {
  const { success, data, error } = copiesEnvironment.safeParse(process.env);
  if (success)
    return {
      endpoint: data.EXTRACTO_COPIES_ENDPOINT,
      bucket: data.EXTRACTO_COPIES_BUCKET,
      accessKeyId: data.EXTRACTO_COPIES_ACCESS_KEY_ID,
      secretAccessKey: data.EXTRACTO_COPIES_SECRET_ACCESS_KEY,
    };
  const wrong = new Set(error.issues.map(({ path }) => path.join(".")));
  console.error(`Photo copies are off, not valid: ${[...wrong].join(", ")}`);
  return null;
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
