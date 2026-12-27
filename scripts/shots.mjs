import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, join, resolve } from "node:path";
import { auditPage } from "./shots-audit.mjs";

const baseUrl = process.env.SHOTS_URL ?? "http://localhost:3000";
const outDir = resolve(
  process.env.SHOTS_DIR ??
    join(tmpdir(), "encaja-shots", basename(resolve("."))),
);
const timeoutMs = Number(process.env.SHOTS_TIMEOUT_MS ?? 110_000);
const wholePage = process.env.SHOTS_FULL === "1";
const cleanupRetries = Number(process.env.SHOTS_CLEANUP_RETRIES ?? 5);
const viewports = [
  { name: "phone", width: 390, height: 844, mobile: true },
  { name: "desktop", width: 1280, height: 800, mobile: false },
];
const schemes = ["light", "dark"];

function findChrome() {
  const names = [
    "google-chrome-stable",
    "google-chrome",
    "chromium",
    "chromium-browser",
  ];
  const dirs = (process.env.PATH ?? "").split(delimiter);
  const found =
    process.env.CHROME ??
    names
      .flatMap((name) => dirs.map((dir) => join(dir, name)))
      .find((path) => existsSync(path));
  if (!found || !existsSync(found)) {
    throw new Error("Chrome not found: install it or set CHROME to its path");
  }
  return found;
}

async function checkRoute(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((error) => {
    throw new Error(
      `Nothing answers at ${url} (${error.cause?.code ?? error.message}): start the app with pnpm dev, or set SHOTS_URL`,
    );
  });
  await response.body?.cancel();
  if (response.status !== 200) {
    throw new Error(`${url} answered ${response.status}`);
  }
  if (response.url !== url.href.replace(url.hash, "")) {
    console.log(`note: ${url.pathname} redirects to ${response.url}`);
  }
}

// DevTools protocol over the pipe Chrome opens on file descriptors 3 and 4.
function connect(chrome) {
  const [, , , input, output] = chrome.stdio;
  const pending = new Map();
  const listeners = new Set();
  let buffer = "";
  let lastId = 0;
  const receive = (text) => {
    const message = JSON.parse(text);
    if (!message.id) return listeners.forEach((listen) => listen(message));
    const { done, fail } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) return fail(new Error(message.error.message));
    done(message.result);
  };
  output.setEncoding("utf8");
  output.on("data", (chunk) => {
    const parts = (buffer + chunk).split("\0");
    buffer = parts.pop();
    parts.forEach(receive);
  });
  const closed = new Error(
    `Chrome stopped before the screenshots were done (limit ${timeoutMs} ms, SHOTS_TIMEOUT_MS)`,
  );
  const lost = new Promise((_, fail) => output.on("close", () => fail(closed)));
  lost.catch(() => {});
  input.on("error", () => {});

  const send = (method, params = {}, sessionId) => {
    const id = ++lastId;
    const reply = new Promise((done, fail) => pending.set(id, { done, fail }));
    input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    return Promise.race([reply, lost]);
  };
  const next = (matches) =>
    Promise.race([
      lost,
      new Promise((done) => {
        const listen = (message) => {
          if (!matches(message)) return;
          listeners.delete(listen);
          done(message);
        };
        listeners.add(listen);
      }),
    ]);
  return { send, next };
}

async function openPage(browser) {
  const { targetId } = await browser.send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await browser.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const page = (method, params) => browser.send(method, params, sessionId);
  await page("Page.enable");
  await page("Page.setLifecycleEventsEnabled", { enabled: true });
  return page;
}

async function load(browser, page, url) {
  // From the same page, a URL with a #fragment would not load a new document.
  await page("Page.navigate", { url: "about:blank" });
  const { loaderId, errorText } = await page("Page.navigate", {
    url: url.href,
  });
  if (errorText) throw new Error(`${url} didn't load: ${errorText}`);
  await browser.next(
    ({ method, params }) =>
      method === "Page.lifecycleEvent" &&
      params.name === "networkIdle" &&
      params.loaderId === loaderId,
  );
  // The dev badge of Next.js would cover the page's own content.
  await page("Runtime.evaluate", {
    expression:
      "document.querySelector('nextjs-portal')?.remove(); document.fonts.ready.then(() => true)",
    awaitPromise: true,
  });
}

async function fullPageClip(page, width) {
  const { cssContentSize } = await page("Page.getLayoutMetrics");
  return {
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height: cssContentSize.height, scale: 1 },
  };
}

async function capture(browser, page, url, viewport, scheme) {
  const { name, ...metrics } = viewport;
  await page("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: scheme }],
  });
  await page("Emulation.setDeviceMetricsOverride", {
    ...metrics,
    deviceScaleFactor: 1,
  });
  await load(browser, page, url);
  const { result } = await page("Runtime.evaluate", {
    expression: `(${auditPage})()`,
    returnByValue: true,
  });
  const area = wholePage ? await fullPageClip(page, metrics.width) : {};
  const { data } = await page("Page.captureScreenshot", {
    format: "png",
    ...area,
  });
  const route = `${url.pathname}${url.search}${url.hash}`.replace(
    /[^a-z0-9]+/gi,
    "-",
  );
  const file = join(
    outDir,
    `${route.replace(/^-|-$/g, "") || "home"}-${name}${scheme === "dark" ? "-dark" : ""}.png`,
  );
  await writeFile(file, Buffer.from(data, "base64"));
  console.log(file);
  const { width, small } = result.value;
  if (width > metrics.width) {
    console.log(`  overflows sideways: ${width}px wide`);
  }
  if (small.length) console.log(`  under 44px tall: ${small.join(", ")}`);
}

async function captureRoute(browser, page, url) {
  const variants = viewports.flatMap((viewport) =>
    schemes.map((scheme) => ({ viewport, scheme })),
  );
  for (const { viewport, scheme } of variants) {
    await capture(browser, page, url, viewport, scheme);
  }
}

function killGroup(pid) {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

async function captureAll(chromePath, urls, deadline) {
  const profile = await mkdtemp(join(tmpdir(), "encaja-chrome-"));
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--hide-scrollbars",
    ],
    {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
      // Its own process group, so that its children can be killed with it.
      detached: true,
      // What the route check left of the limit, so that the whole run keeps to it.
      timeout: Math.max(1, deadline - Date.now()),
      killSignal: "SIGKILL",
    },
  );
  const clean = () => {
    killGroup(chrome.pid);
    rmSync(profile, {
      recursive: true,
      force: true,
      maxRetries: cleanupRetries,
    });
  };
  const interrupt = () => {
    clean();
    process.exit(130);
  };
  process
    .once("SIGINT", interrupt)
    .once("SIGTERM", interrupt)
    .once("SIGHUP", interrupt);
  try {
    await once(chrome, "spawn").catch((error) => {
      throw new Error(`Chrome didn't start (${error.code}): check CHROME`);
    });
    const exited = once(chrome, "exit");
    const browser = connect(chrome);
    const page = await openPage(browser);
    for (const url of urls) await captureRoute(browser, page, url);
    await browser.send("Browser.close");
    await exited;
  } finally {
    clean();
  }
}

async function main(paths) {
  if (!paths.length) throw new Error("usage: pnpm shots <path>...");
  const chromePath = findChrome();
  const urls = paths.map((path) => new URL(path, baseUrl));
  const deadline = Date.now() + timeoutMs;
  await Promise.all(urls.map(checkRoute));
  await mkdir(outDir, { recursive: true });
  await captureAll(chromePath, urls, deadline);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`FAILED  ${error.message}`);
  process.exitCode = 1;
});
