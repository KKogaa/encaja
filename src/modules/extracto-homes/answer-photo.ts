import "server-only";
import { z } from "zod";
import {
  getExtractoPhotos,
  getExtractoProjectPhotos,
} from "@/modules/shared-listings/data";
import { photoCopiesConfig, photoRules } from "./config";
import { downloadCopy } from "./download-copy";
import {
  downloadPhoto,
  type Download,
  type PhotoFailure,
} from "./download-photo";
import { photoOwner } from "./photo-segment";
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

function photo(segment: string, bytes: Buffer): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...sharedHeaders,
      "Content-Type": "image/webp",
      "Cache-Control": `public, max-age=${browserSeconds}`,
      "Vercel-CDN-Cache-Control": `max-age=${cacheSeconds.photo}`,
      "Vercel-Cache-Tag": `foto-${segment},fotos`,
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

export async function answerPhoto(
  requestUrl: string,
  path: string[],
): Promise<Response> {
  const asked = address.safeParse(path);
  const { pathname, search } = new URL(requestUrl);
  const isExact = !search && pathname === `/fotos/${path.join("/")}`;
  if (!asked.success || !isExact) return notFound("refused");
  const [{ kind, code, segment }, id, size] = asked.data;
  const found = await readers[kind]([code]);
  if (found.status === "unavailable") return unavailable();
  if (found.status === "off") return notFound("refused");
  const wanted = found.photos.find((candidate) => candidate.id === id);
  if (!wanted) return notFound("refused");
  const result = await fetchPhoto(wanted, size);
  if ("bytes" in result) return photo(segment, result.bytes);
  console.warn(`Extracto photo not shown: ${result.reason}`);
  return notFound(result.status);
}
