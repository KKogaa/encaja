import { join } from "node:path";
import { pathToFileURL } from "node:url";

type Env = Record<string, string | undefined>;

type DatabaseConfig = { url: string; authToken?: string; timeout: number };

export const busyWaitMs = 5_000;

const previewHost = "encaja-preview-";

function hostedUrl({ TURSO_DATABASE_URL, VERCEL_ENV }: Env): string {
  if (!TURSO_DATABASE_URL) throw new Error("TURSO_DATABASE_URL is not set");
  if (VERCEL_ENV !== "production" && VERCEL_ENV !== "preview")
    throw new Error("VERCEL_ENV must be production or preview");
  const url = URL.parse(TURSO_DATABASE_URL);
  if (url?.protocol !== "libsql:" || !url.hostname)
    throw new Error("TURSO_DATABASE_URL must be a libsql:// address");
  const isPreview = url.hostname.toLowerCase().startsWith(previewHost);
  if (isPreview !== (VERCEL_ENV === "preview"))
    throw new Error(
      `TURSO_DATABASE_URL is not the ${VERCEL_ENV} database: only preview uses a host that starts with ${previewHost}`,
    );
  return TURSO_DATABASE_URL;
}

function localUrl({ TURSO_DATABASE_URL }: Env, directory: string): string {
  return (
    TURSO_DATABASE_URL ||
    pathToFileURL(join(directory, "data", "encaja.db")).href
  );
}

export function databaseConfig(env: Env, directory: string): DatabaseConfig {
  const isHosted = Boolean(env.VERCEL || env.VERCEL_ENV);
  return {
    url: isHosted ? hostedUrl(env) : localUrl(env, directory),
    authToken: env.TURSO_AUTH_TOKEN || undefined,
    timeout: busyWaitMs,
  };
}
