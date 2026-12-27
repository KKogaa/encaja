import "server-only";
import { activeSource, allowedFor } from "@/modules/shared-listings/permission";
import { extractoProjectsSourceId } from "@/modules/shared-listings/schema";
import { getDb } from "@/server/db";
import { extractoConfig } from "./config";
import {
  extractoProjectSchema,
  projectColumns,
  type ExtractoProject,
} from "./projects-schema";
import { loggableKind, readView } from "./read-view";

const query = `SELECT ${projectColumns.join(", ")} FROM encaja_projects_v1`;

export type ExtractoProjects =
  | { status: "off" }
  | { status: "unavailable" }
  | { status: "read"; sourceName: string; projects: ExtractoProject[] };

/** Off without an active `extracto-projects` permission or a connection. */
export async function getActiveExtractoProjects(): Promise<ExtractoProjects> {
  const permission = await getDb().listingSource.findFirst({
    where: {
      id: extractoProjectsSourceId,
      ...activeSource(),
      ...allowedFor.free,
    },
  });
  if (!permission) return { status: "off" };
  const config = extractoConfig();
  if (!config) return { status: "off" };
  try {
    const rows = await readView(config, query);
    const projects = rows.flatMap((row) => {
      const parsed = extractoProjectSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    });
    const leftOut = rows.length - projects.length;
    if (leftOut > 0) console.warn(`Extracto projects left out: ${leftOut}`);
    return { status: "read", sourceName: permission.name, projects };
  } catch (error) {
    console.error(`Extracto projects unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
