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
import { loggableKind, parseRows, readView, withCodes } from "./read-view";

const query = `SELECT ${projectColumns.join(", ")} FROM encaja_projects_v1`;

export type ExtractoProjects =
  | { status: "off"; notConnected?: boolean }
  | { status: "unavailable" }
  | {
      status: "read";
      sourceName: string;
      projects: ExtractoProject[];
      invalidCodes?: string[];
    };

/** Off without an active `extracto-projects` permission or a connection. */
export async function getActiveExtractoProjects(
  codes?: string[],
): Promise<ExtractoProjects> {
  const permission = await getDb().listingSource.findFirst({
    where: {
      id: extractoProjectsSourceId,
      ...activeSource(),
      ...allowedFor.free,
    },
  });
  if (!permission) return { status: "off" };
  const config = extractoConfig();
  if (!config) return { status: "off", notConnected: true };
  try {
    const rows = await readView(config, withCodes(query, codes));
    const { homes: projects, invalidCodes } = parseRows<ExtractoProject>(
      "projects",
      rows,
      extractoProjectSchema,
    );
    return {
      status: "read",
      sourceName: permission.name,
      projects,
      ...(invalidCodes.length > 0 && { invalidCodes }),
    };
  } catch (error) {
    console.error(`Extracto projects unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
