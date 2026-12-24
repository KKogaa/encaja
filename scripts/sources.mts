import "./use-worktree-database.mjs";
import { runSourcesCommand } from "@/modules/shared-listings/command";
import { getDb } from "@/server/db";

const { ok, lines } = await runSourcesCommand(process.argv.slice(2));
console.log(lines.join("\n"));
await getDb().$disconnect();
process.exitCode = ok ? 0 : 1;
