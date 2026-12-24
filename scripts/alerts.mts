import "./use-worktree-database.mjs";
import { runAlertsCommand } from "@/modules/alerts/alerts-command";
import { getDb } from "@/server/db";

const { ok, lines } = await runAlertsCommand();
console.log(lines.join("\n"));
await getDb().$disconnect();
process.exitCode = ok ? 0 : 1;
