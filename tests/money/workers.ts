import { fork, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import type { Action, Answer, Order } from "./worker.mts";

export type Helper = "protected" | "no-transaction" | "read-first";

const processes = ["a", "b"];
const defaultCalls = 5;
const headStartMs = 15;

function nextMessage(worker: ChildProcess): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const stopped = () => reject(new Error("A money worker stopped"));
    worker.once("exit", stopped);
    worker.once("message", (message) => {
      worker.off("exit", stopped);
      resolve(message);
    });
  });
}

function startWorker(helper: Helper, env: NodeJS.ProcessEnv): ChildProcess {
  return fork(join(import.meta.dirname, "worker.mts"), {
    execArgv: ["--import", "tsx"],
    env: {
      ...env,
      TSX_TSCONFIG_PATH: join(import.meta.dirname, `tsconfig.${helper}.json`),
    },
  });
}

async function stopWorker(worker: ChildProcess): Promise<void> {
  if (worker.exitCode !== null || worker.signalCode !== null) return;
  const stopped = once(worker, "exit");
  worker.kill();
  await stopped;
}

export function startWorkers(helper: Helper, env: NodeJS.ProcessEnv) {
  const workers = processes.map((name) => ({
    name,
    process: startWorker(helper, env),
  }));

  return {
    ready: () =>
      Promise.all(workers.map(({ process }) => nextMessage(process))),

    async runTogether(
      action: Action,
      target: { ownerId: string; purchaseId: string },
      calls = defaultCalls,
    ): Promise<Answer[]> {
      const startAt = Date.now() + headStartMs;
      const answers = workers.map(({ name, process }) => {
        const answer = nextMessage(process) as Promise<Answer[]>;
        const order: Order = {
          action,
          startAt,
          calls,
          target: { ...target, tag: name },
        };
        process.send(order);
        return answer;
      });
      return (await Promise.all(answers)).flat();
    },

    stop: () => Promise.all(workers.map(({ process }) => stopWorker(process))),
  };
}
