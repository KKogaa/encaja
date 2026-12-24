import "./use-worktree-database.mjs";
import { runRefundsCommand } from "@/modules/purchases/refunds-command";
import { getDb } from "@/server/db";

const { ok, lines } = await runRefundsCommand(process.argv.slice(2));
console.log(lines.join("\n"));
await getDb().$disconnect();
process.exitCode = ok ? 0 : 1;
