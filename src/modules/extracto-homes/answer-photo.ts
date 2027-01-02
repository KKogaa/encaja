import "server-only";
import { z } from "zod";
import {
  getExtractoPhotos,
  getExtractoProjectPhotos,
} from "@/modules/shared-listings/data";
import { readCurrentCodes } from "./codes";
import { photoCopiesConfig, photoRules } from "./config";
import { downloadCopy } from "./download-copy";
import {
  downloadPhoto,
  type Download,
  type PhotoFailure,
} from "./download-photo";
import { photoOwner, type PhotoOwner } from "./photo-segment";
import type { HomePhoto } from "./photos";
import { resizePhoto, type Resized } from "./resize-photo";

const { browserSeconds, cacheSeconds, sizes } = photoRules;

const readers = {
  home: getExtractoPhotos,
  project: getExtractoProjectPhotos,
};

const owner = z.string().transform((segment, context) => {
  const found = photoOwner(segment);
  if (found) return { ...found, segment };
  context.addIssue({ code: "custom", message: "Unknown code" });
  return z.NEVER;
});

const address = z.tuple([
  owner,
  z.string().regex(/^[0-9a-f]{16}$/),
  z.string().transform((width, context) => {
    const size = sizes.get(width);
    if (size) return size;
    context.addIssue({ code: "custom", message: "Unknown width" });
    return z.NEVER;
  }),
]);

const sharedHeaders = {
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

const onlyVercelKeepsIt = "public, max-age=0, must-revalidate";

function notFound(status: PhotoFailure["status"]): Response {
  return new Response(null, {
    status: 404,
    headers: {
      ...sharedHeaders,
      "Cache-Control": onlyVercelKeepsIt,
      "Vercel-CDN-Cache-Control": `max-age=${cacheSeconds[status]}`,
    },
  });
}

function unavailable(): Response {
  return new Response(null, {
    status: 503,
    headers: { ...sharedHeaders, "Cache-Control": "no-store" },
  });
}

function photo(segments: string[], bytes: Buffer): Response {
  const tags = segments.map((segment) => `foto-${segment}`);
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...sharedHeaders,
      "Content-Type": "image/webp",
      "Cache-Control": `public, max-age=${browserSeconds}`,
      "Vercel-CDN-Cache-Control": `max-age=${cacheSeconds.photo}`,
      "Vercel-Cache-Tag": [...tags, "fotos"].join(","),
    },
  });
}

async function fetchPhoto(
  { url, copy_id }: HomePhoto,
  size: z.infer<typeof address>[2],
): Promise<Download | Resized> {
  const copies = copy_id && photoCopiesConfig();
  if (copies) return downloadCopy(copies, copy_id, size);
  const original = await downloadPhoto(url);
  return original.status === "downloaded"
    ? resizePhoto(original.bytes, size)
    : original;
}

type Wanted =
  | { status: "found"; photo: HomePhoto; segments: string[] }
  | { status: "missing" }
  | { status: "unavailable" };

async function findMovedPhoto(code: string, id: string): Promise<Wanted> {
  const codes = await readCurrentCodes([code], photoRules.viewTimeMs);
  if (codes.status === "unavailable") return { status: "unavailable" };
  const current = codes.current.get(code);
  if (!current) return { status: "missing" };
  const found = await readers.home([current]);
  if (found.status === "unavailable") return { status: "unavailable" };
  if (found.status === "off") return { status: "missing" };
  const wanted = found.photos.find((candidate) => candidate.id === id);
  return wanted
    ? { status: "found", photo: wanted, segments: [code, current] }
    : { status: "missing" };
}

async function findPhoto(
  { kind, code, segment }: PhotoOwner & { segment: string },
  id: string,
): Promise<Wanted> {
  const found = await readers[kind]([code]);
  if (found.status === "unavailable") return { status: "unavailable" };
  if (found.status === "off") return { status: "missing" };
  const wanted = found.photos.find((candidate) => candidate.id === id);
  if (wanted) return { status: "found", photo: wanted, segments: [segment] };
  return kind === "home" ? findMovedPhoto(code, id) : { status: "missing" };
}

export async function answerPhoto(
  requestUrl: string,
  path: string[],
): Promise<Response> {
  const asked = address.safeParse(path);
  const { pathname, search } = new URL(requestUrl);
  const isExact = !search && pathname === `/fotos/${path.join("/")}`;
  if (!asked.success || !isExact) return notFound("refused");
  const [home, id, size] = asked.data;
  const wanted = await findPhoto(home, id);
  if (wanted.status === "unavailable") return unavailable();
  if (wanted.status === "missing") return notFound("refused");
  const result = await fetchPhoto(wanted.photo, size);
  if ("bytes" in result) return photo(wanted.segments, result.bytes);
  console.warn(`Extracto photo not shown: ${result.reason}`);
  return notFound(result.status);
}
