import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = process.env.SMOKE_PORT ?? "3199";
const target = process.argv[2];
const baseUrl = target ?? `http://127.0.0.1:${PORT}`;

const probe = () =>
  fetch(baseUrl).then(
    (response) => ({ response }),
    (error) => ({ error }),
  );

if (!target && (await probe()).response) {
  throw new Error(`${baseUrl} is already in use; set SMOKE_PORT`);
}

const server = target
  ? null
  : spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "-p", PORT],
      { stdio: "inherit" },
    );

async function waitForServer() {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server?.exitCode != null)
      throw new Error(`next start exited with ${server.exitCode}`);
    const { response, error } = await probe();
    if (response) return response;
    lastError = error;
    await sleep(500);
  }
  throw new Error(
    `${baseUrl} did not respond: ${lastError.cause?.message || lastError.cause?.code || lastError.message}`,
  );
}

function check(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`ok  ${message}`);
}

try {
  const home = await waitForServer();
  const html = await home.text();
  check(home.status === 200, "home page responds with 200");
  check(
    html.includes("https://github.com/KKogaa/encaja"),
    "home page links to the source code",
  );

  const api = await fetch(new URL("/api/districts", baseUrl));
  check(api.status === 200, "GET /api/districts responds with 200");
  const { districts } = await api.json();
  check(
    districts.length > 0,
    "GET /api/districts returns districts from the database",
  );
} catch (error) {
  console.error(`FAILED  ${error.message}`);
  process.exitCode = 1;
} finally {
  server?.kill();
}
