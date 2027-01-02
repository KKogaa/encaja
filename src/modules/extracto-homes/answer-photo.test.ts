// @vitest-environment node
import { LibsqlError } from "@libsql/client";
import sharp, { type Sharp } from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/fotos/[...path]/route";
import { photoRules } from "./config";
import { projectSegment } from "./photo-segment";
import { fakeDb } from "../../../tests/fake-db";
import { idOf, noisyPicture, picture } from "../../../tests/photos";

const fake = fakeDb();
const getDb = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb }));

const client = vi.hoisted(() => ({
  create: vi.fn(),
  execute: vi.fn(),
  close: vi.fn(),
}));
vi.mock("@libsql/client", async (original) => ({
  ...(await original<typeof import("@libsql/client")>()),
  createClient: client.create,
}));

const site = vi.fn<typeof fetch>();
const log = { warn: vi.fn(), error: vi.fn() };

const host = "pictures.invented.example";
const url = `https://${host}/a/1.jpg?size=big`;
const copyId = "0123456789abcdef".repeat(2);
const row = {
  code: "home1",
  position: 1,
  url,
  source: "invented.example",
  copy_id: null,
};

function permit(permission: object = {}) {
  fake.reset();
  fake.insert("listingSource", {
    id: "extracto",
    allowPhotos: true,
    ...permission,
  });
}

type Query = { sql: string; args: string[] };
const asksCodes = ({ sql }: Query) => sql.includes("encaja_home_codes_v1");

function hasPhoto(photo: object = {}) {
  client.execute.mockImplementation(async (query: Query) => ({
    rows: asksCodes(query) ? [] : [{ ...row, ...photo }],
  }));
}

function sends(body: BodyInit | null, type = "image/jpeg", status = 200) {
  site.mockImplementation(
    async () =>
      new Response(body, { status, headers: { "Content-Type": type } }),
  );
}

async function sendsPicture(image: Sharp) {
  sends(new Uint8Array(await image.jpeg({ quality: 100 }).toBuffer()));
}

function ask(path = `home1/${idOf(url)}/320`) {
  const [pathname = ""] = path.split("?");
  return GET(new Request(`https://encaja.example/fotos/${path}`), {
    params: Promise.resolve({
      path: pathname.split("/").map(decodeURIComponent),
    }),
  });
}

async function received(response: Response) {
  expect(response.status).toBe(200);
  const bytes = Buffer.from(await response.arrayBuffer());
  return { bytes, ...(await sharp(bytes).metadata()) };
}

async function expectNotFound(response: Response, seconds: number) {
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("");
  expect(response.headers.get("Vercel-CDN-Cache-Control")).toBe(
    `max-age=${seconds}`,
  );
}

const logged = () =>
  JSON.stringify([log.warn.mock.calls, log.error.mock.calls]);

beforeEach(async () => {
  vi.stubEnv("EXTRACTO_DATABASE_URL", "libsql://homes.invented.example");
  vi.stubEnv("EXTRACTO_DATABASE_TOKEN", "invented-token");
  vi.stubEnv("EXTRACTO_PHOTO_HOSTS", `other.example, ${host}`);
  vi.stubGlobal("fetch", site);
  vi.spyOn(console, "warn").mockImplementation(log.warn);
  vi.spyOn(console, "error").mockImplementation(log.error);
  getDb.mockReturnValue(fake.db);
  client.create.mockReturnValue(client);
  permit();
  hasPhoto();
  await sendsPicture(picture(1600, 1200));
});

afterEach(() => {
  expect(logged()).not.toMatch(/invented|home1|0123456789abcdef/);
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("a photo that is allowed", () => {
  it("arrives as a smaller WebP that Vercel and the browser keep for a while", async () => {
    const response = await ask();

    expect(Object.fromEntries(response.headers)).toEqual({
      "cache-control": "public, max-age=3600",
      "content-type": "image/webp",
      "cross-origin-resource-policy": "same-origin",
      "vercel-cache-tag": "foto-home1,fotos",
      "vercel-cdn-cache-control": "max-age=43200",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex",
    });
    expect(await received(response)).toMatchObject({
      format: "webp",
      width: 320,
      height: 240,
    });
  });

  it("asks the site without anything of the visitor, and follows no redirect", async () => {
    await ask();

    expect(site).toHaveBeenCalledExactlyOnceWith(url, {
      cache: "no-store",
      headers: {
        accept: "image/jpeg, image/png, image/webp, image/avif",
        "user-agent": "encaja",
      },
      redirect: "manual",
      signal: expect.any(AbortSignal),
    });
  });

  it("is never enlarged", async () => {
    await sendsPicture(picture(200, 100));

    expect(await received(await ask())).toMatchObject({
      width: 200,
      height: 100,
    });
  });

  it("is turned the right way up and loses its hidden data", async () => {
    const taken = picture(1600, 1200).withExif({
      IFD0: { Artist: "Invented" },
      IFD3: { GPSLatitudeRef: "S", GPSLatitude: "12/1 0/1 0/1" },
    });
    await sendsPicture(taken.withMetadata({ orientation: 6 }));

    const shown = await received(await ask());

    expect(shown).toMatchObject({ width: 320, height: 427 });
    expect(shown.exif).toBeUndefined();
    expect(shown.orientation).toBeUndefined();
  });

  it.each([
    { width: 640, mostBytes: 60_000 },
    { width: 960, mostBytes: 150_000 },
  ])("loses quality until it fits: %o", async ({ width, mostBytes }) => {
    const original = await noisyPicture(1600, 1200, 50).jpeg().toBuffer();
    sends(new Uint8Array(original));
    const best = sharp(original).resize(width).webp({ quality: 70 });

    const { bytes } = await received(await ask(`home1/${idOf(url)}/${width}`));

    expect((await best.toBuffer()).length).toBeGreaterThan(mostBytes);
    expect(bytes.length).toBeLessThanOrEqual(mostBytes);
  });

  it.each(["jpeg", "png", "webp", "avif"] as const)(
    "can be %s, whatever the site says it is",
    async (format) => {
      const bytes = await picture(400, 300).toFormat(format).toBuffer();
      sends(new Uint8Array(bytes), "application/octet-stream");

      expect(await received(await ask())).toMatchObject({ format: "webp" });
    },
  );
});

describe("an address that isn't ours", () => {
  const id = idOf(url);

  it.each([
    `home1/${id}/500`,
    `home1/${id}/0320`,
    `home1/${id.slice(1)}/320`,
    `home1/${id.toUpperCase()}x/320`,
    `home,1/${id}/320`,
    `home1/${id}`,
    `home1/${id}/320/more`,
    `home1/${id}/320?again=1`,
    `%68ome1/${id}/320`,
    `home1/${id}/%33%32%30`,
  ])("answers 404 to %s and reads nothing", async (path) => {
    await expectNotFound(await ask(path), 3_600);

    expect(getDb).not.toHaveBeenCalled();
    expect(client.create).not.toHaveBeenCalled();
    expect(site).not.toHaveBeenCalled();
  });

  it("lets Vercel keep the 404 and the browser not, because no-store would stop both", async () => {
    const response = await ask(`home1/${id}/500`);

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate",
    );
  });

  it("answers 404 to a photo that the home doesn't have", async () => {
    await expectNotFound(
      await ask(`home1/${idOf("https://a.example")}/320`),
      3_600,
    );

    expect(site).not.toHaveBeenCalled();
  });
});

describe("a photo of a home that has another code now", () => {
  function moved(codes: () => object[]) {
    client.execute.mockImplementation(async (query: Query) => {
      if (asksCodes(query)) return { rows: codes() };
      return {
        rows: query.args.includes("home2") ? [{ ...row, code: "home2" }] : [],
      };
    });
  }

  it("arrives by its old address, and either code removes it from the cache", async () => {
    moved(() => [{ code: "home1", current_code: "home2" }]);

    const response = await ask();

    expect(response.status).toBe(200);
    expect(response.headers.get("Vercel-Cache-Tag")).toBe(
      "foto-home1,foto-home2,fotos",
    );
  });

  it("is not called missing while the codes can't be read", async () => {
    moved(() => {
      throw new Error("offline");
    });

    const response = await ask();

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(site).not.toHaveBeenCalled();
  });

  it("waits for the codes no longer than for the photos", async () => {
    vi.useFakeTimers();
    client.execute.mockImplementation((query: Query) =>
      asksCodes(query) ? new Promise(() => {}) : Promise.resolve({ rows: [] }),
    );

    const response = ask();
    await vi.advanceTimersByTimeAsync(photoRules.viewTimeMs);
    vi.useRealTimers();

    expect((await response).status).toBe(503);
  });

  it("is missing when the home it joined doesn't have it", async () => {
    moved(() => [{ code: "home1", current_code: "home3" }]);

    await expectNotFound(await ask(), 3_600);
  });
});

describe("photos that aren't allowed", () => {
  it.each([
    { allowPhotos: false },
    { withdrawnAt: new Date("2026-12-01") },
    { expiresOn: new Date("2026-12-01") },
    { id: "another-source" },
  ])("reads nothing of extracto's with the permission %o", async (ended) => {
    permit(ended);

    await expectNotFound(await ask(), 3_600);

    expect(client.create).not.toHaveBeenCalled();
    expect(site).not.toHaveBeenCalled();
  });

  it.each([
    "",
    " ",
    `${host},`,
    `${host}, https://other.example`,
    `${host}, *.example`,
    `${host}:443`,
    `${host}/a`,
    `${host}, 10.0.0.1`,
    `${host}, [::1]`,
    `${host}, localhost`,
    `${host}=`,
    `${host}=a=b`,
    `=Portal de Prueba`,
  ])("reads nothing at all with the hosts %o", async (hosts) => {
    vi.stubEnv("EXTRACTO_PHOTO_HOSTS", hosts);

    await expectNotFound(await ask(), 3_600);

    expect(getDb).not.toHaveBeenCalled();
    expect(client.create).not.toHaveBeenCalled();
    expect(site).not.toHaveBeenCalled();
  });

  it.each([
    `http://${host}/1.jpg`,
    `https://${host}:8443/1.jpg`,
    `https://someone@${host}/1.jpg`,
    `https://:secret@${host}/1.jpg`,
    `https://${host}.elsewhere.example/1.jpg`,
    `https://more.${host}/1.jpg`,
    `https://elsewhere.example/${host}/1.jpg`,
    "https://10.0.0.1/1.jpg",
    "not an address",
  ])("never asks for %s", async (address) => {
    hasPhoto({ url: address });

    await expectNotFound(await ask(`home1/${idOf(address)}/320`), 3_600);

    expect(site).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledWith("Extracto photos left out: 1");
  });
});

describe("a site that doesn't send a photo", () => {
  it.each([301, 302, 401, 403, 404, 410])(
    "takes %i as final and doesn't ask again",
    async (status) => {
      sends(null, "image/jpeg", status);

      await expectNotFound(await ask(), 3_600);

      expect(site).toHaveBeenCalledOnce();
      expect(log.warn).toHaveBeenCalledWith(
        `Extracto photo not shown: status ${status}`,
      );
    },
  );

  it.each([429, 500, 503])("forgets a %i after a minute", async (status) => {
    sends(null, "image/jpeg", status);

    await expectNotFound(await ask(), 60);
  });

  it("forgets a connection that failed after a minute", async () => {
    site.mockRejectedValue(new TypeError(`fetch failed: ${url}`));

    await expectNotFound(await ask(), 60);
    expect(log.warn).toHaveBeenCalledWith(
      "Extracto photo not shown: TypeError",
    );
  });

  it("gives the site 5 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    site.mockRejectedValue(new DOMException("Too slow", "TimeoutError"));

    await expectNotFound(await ask(), 60);

    expect(timeout).toHaveBeenCalledWith(5_000);
    expect(log.warn).toHaveBeenCalledWith(
      "Extracto photo not shown: TimeoutError",
    );
  });

  it.each([
    ["an SVG", "<svg xmlns='http://www.w3.org/2000/svg'/>", "image/svg+xml"],
    ["a GIF", "GIF89a", "image/gif"],
    ["a page", "<html></html>", "text/html"],
    ["an SVG that says it is a JPEG", "<svg/>", "image/jpeg"],
    ["a page that says it is a PNG", "<html></html>", "image/png"],
  ])("refuses %s", async (_, body, type) => {
    sends(Buffer.from(body, "latin1"), type);

    await expectNotFound(await ask(), 3_600);
    expect(log.warn).toHaveBeenCalledWith("Extracto photo not shown: type");
  });

  it("refuses a file that starts as a JPEG and is something else", async () => {
    sends(Buffer.from("ffd8ff00ffd8ff00", "hex"));

    await expectNotFound(await ask(), 3_600);
    expect(log.warn).toHaveBeenCalledWith(
      "Extracto photo not shown: unreadable",
    );
  });

  it("stops reading a file of more than 5 MB", async () => {
    let sent = 0;
    const endless = new ReadableStream({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(1_000_000));
      },
    });
    sends(endless);

    await expectNotFound(await ask(), 3_600);
    expect(sent).toBeLessThan(9);
    expect(log.warn).toHaveBeenCalledWith("Extracto photo not shown: size");
  });

  it.each([
    [8_193, 1],
    [1, 8_193],
    [8_000, 5_001],
  ])("refuses a picture of %i by %i", async (width, height) => {
    const bytes = await picture(width, height).png().toBuffer();
    sends(new Uint8Array(bytes), "image/png");

    await expectNotFound(await ask(), 3_600);
    expect(log.warn).toHaveBeenCalledWith("Extracto photo not shown: pixels");
  });

  it("refuses a picture that is too heavy at the lowest quality", async () => {
    await sendsPicture(noisyPicture(640, 1600, 120));

    await expectNotFound(await ask(`home1/${idOf(url)}/640`), 3_600);
    expect(log.warn).toHaveBeenCalledWith("Extracto photo not shown: weight");
  });
});

describe("a database that doesn't answer", () => {
  function expectUnavailable(response: Response) {
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.has("Vercel-CDN-Cache-Control")).toBe(false);
    expect(site).not.toHaveBeenCalled();
  }

  it("answers 503 when it is encaja's, and nobody keeps it", async () => {
    getDb.mockImplementation(() => {
      throw new TypeError("invented");
    });

    expectUnavailable(await ask());
    expect(log.error).toHaveBeenCalledWith(
      "Photo permission unavailable: TypeError",
    );
  });

  it("answers 503 when it is extracto's, and nobody keeps it", async () => {
    client.execute.mockRejectedValue(
      new LibsqlError("no such table: invented", "SQLITE_UNKNOWN"),
    );

    expectUnavailable(await ask());
    expect(log.error).toHaveBeenCalledWith(
      "Extracto photos unavailable: SQLITE_UNKNOWN",
    );
  });
});

describe("a photo with our own copy", () => {
  const settings = {
    EXTRACTO_COPIES_ENDPOINT: "https://copies.invented.example",
    EXTRACTO_COPIES_BUCKET: "invented-bucket",
    EXTRACTO_COPIES_ACCESS_KEY_ID: "invented-key",
    EXTRACTO_COPIES_SECRET_ACCESS_KEY: "invented-secret",
  };

  async function sendsCopy(image: Sharp) {
    const bytes = await image.webp().toBuffer();
    sends(new Uint8Array(bytes), "image/webp");
    return bytes;
  }

  function askedAddresses() {
    return site.mock.calls.map(([asked]) => new Request(asked).url);
  }

  const copyOf = (width: number) =>
    `https://copies.invented.example/invented-bucket/${copyId}/${width}.webp`;

  beforeEach(() => {
    Object.entries(settings).forEach(([name, value]) =>
      vi.stubEnv(name, value),
    );
    hasPhoto({ copy_id: copyId });
  });

  it.each([320, 640, 960])(
    "is sent at %i as it was stored, without asking the site",
    async (width) => {
      const stored = await sendsCopy(picture(width, 200));

      const response = await ask(`home1/${idOf(url)}/${width}`);

      expect(Object.fromEntries(response.headers)).toEqual({
        "cache-control": "public, max-age=3600",
        "content-type": "image/webp",
        "cross-origin-resource-policy": "same-origin",
        "vercel-cache-tag": "foto-home1,fotos",
        "vercel-cdn-cache-control": "max-age=43200",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex",
      });
      expect((await received(response)).bytes.equals(stored)).toBe(true);
      expect(askedAddresses()).toEqual([copyOf(width)]);
    },
  );

  it("is asked for with a signature that doesn't carry the secret", async () => {
    await sendsCopy(picture(320, 200));

    await ask();

    const [asked, options] = site.mock.calls[0]!;
    const { headers, method } = new Request(asked);
    expect(method).toBe("GET");
    expect(headers.get("authorization")).toMatch(
      /^AWS4-HMAC-SHA256 Credential=invented-key\/\d{8}\/auto\/s3\/aws4_request, /,
    );
    expect(JSON.stringify([...headers])).not.toContain("invented-secret");
    expect(options).toMatchObject({ cache: "no-store", redirect: "manual" });
  });

  it.each([302, 403, 404, 429, 500])(
    "shows the tile for a minute when the bucket answers %i",
    async (status) => {
      sends(null, "application/xml", status);

      await expectNotFound(await ask(), 60);

      expect(askedAddresses()).toEqual([copyOf(320)]);
      expect(log.warn).toHaveBeenCalledWith(
        `Extracto photo not shown: copy status ${status}`,
      );
    },
  );

  it("shows the tile for a minute when the bucket takes over 5 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    site.mockRejectedValue(new DOMException("Too slow", "TimeoutError"));

    await expectNotFound(await ask(), 60);

    expect(timeout).toHaveBeenCalledWith(5_000);
    expect(askedAddresses()).toEqual([copyOf(320)]);
    expect(log.warn).toHaveBeenCalledWith(
      "Extracto photo not shown: copy TimeoutError",
    );
  });

  it("isn't sent when it isn't a WebP", async () => {
    await sendsPicture(picture(320, 200));

    await expectNotFound(await ask(), 3_600);

    expect(askedAddresses()).toEqual([copyOf(320)]);
    expect(log.warn).toHaveBeenCalledWith(
      "Extracto photo not shown: copy type",
    );
  });

  it.each([
    [320, 60_000],
    [640, 60_000],
    [960, 150_000],
  ])("at %i can weigh %i bytes and no more", async (width, mostBytes) => {
    const file = Buffer.alloc(mostBytes + 1);
    file.write("RIFF", 0, "latin1");
    file.write("WEBP", 8, "latin1");
    const path = `home1/${idOf(url)}/${width}`;

    sends(new Uint8Array(file.subarray(0, mostBytes)));
    expect((await ask(path)).status).toBe(200);
    sends(new Uint8Array(file));
    await expectNotFound(await ask(path), 3_600);

    expect(askedAddresses()).toEqual([copyOf(width), copyOf(width)]);
    expect(log.warn).toHaveBeenCalledExactlyOnceWith(
      "Extracto photo not shown: copy weight",
    );
  });

  it("isn't asked for once photos are turned off here", async () => {
    permit({ allowPhotos: false });

    await expectNotFound(await ask(), 3_600);

    expect(site).not.toHaveBeenCalled();
  });

  it("isn't asked for once extracto's view doesn't have the photo", async () => {
    client.execute.mockResolvedValue({ rows: [] });

    await expectNotFound(await ask(), 3_600);

    expect(site).not.toHaveBeenCalled();
  });

  it.each([
    ["EXTRACTO_COPIES_ENDPOINT", ""],
    ["EXTRACTO_COPIES_ENDPOINT", "http://copies.invented.example"],
    ["EXTRACTO_COPIES_ENDPOINT", "https://copies.invented.example/bucket"],
    ["EXTRACTO_COPIES_BUCKET", ""],
    ["EXTRACTO_COPIES_BUCKET", "invented/bucket"],
    ["EXTRACTO_COPIES_ACCESS_KEY_ID", ""],
    ["EXTRACTO_COPIES_SECRET_ACCESS_KEY", ""],
  ])("comes from the site when %s is %o", async (name, value) => {
    vi.stubEnv(name, value);

    expect(await received(await ask())).toMatchObject({ width: 320 });

    expect(askedAddresses()).toEqual([url]);
    expect(log.error).toHaveBeenCalledExactlyOnceWith(
      `Photo copies are off, not valid: ${name}`,
    );
  });

  it("comes from the site when there are no settings, and names them all", async () => {
    Object.keys(settings).forEach((name) => vi.stubEnv(name, undefined));

    expect(await received(await ask())).toMatchObject({ width: 320 });

    expect(askedAddresses()).toEqual([url]);
    expect(log.error).toHaveBeenCalledExactlyOnceWith(
      `Photo copies are off, not valid: ${Object.keys(settings).join(", ")}`,
    );
  });

  it("isn't looked for when the photo has none yet", async () => {
    hasPhoto();

    expect(await received(await ask())).toMatchObject({ width: 320 });

    expect(askedAddresses()).toEqual([url]);
    expect(log.error).not.toHaveBeenCalled();
  });
});

describe("a project's photo", () => {
  const code = "projects.invalid:7";
  const segment = projectSegment(code)!;
  const path = `${segment}/${idOf(url)}/320`;

  beforeEach(() => hasPhoto({ code }));

  it("comes from the projects view, tagged so it can be purged", async () => {
    permit({ id: "extracto-projects" });

    const response = await ask(path);

    expect(response.status).toBe(200);
    expect(response.headers.get("Vercel-Cache-Tag")).toBe(
      `foto-${segment},fotos`,
    );
    expect(client.execute).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        sql: expect.stringContaining("FROM encaja_project_photos_v1 "),
        args: [code],
      }),
    );
  });

  it("isn't allowed by the homes' permission", async () => {
    await expectNotFound(await ask(path), 3_600);
    expect(client.execute).not.toHaveBeenCalled();
  });

  it("doesn't allow a home's photo", async () => {
    permit({ id: "extracto-projects" });

    await expectNotFound(await ask(), 3_600);
    expect(client.execute).not.toHaveBeenCalled();
  });
});
