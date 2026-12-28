import "server-only";
import { photoRules } from "./config";
import { loggableKind } from "./read-view";

export type PhotoFailure = { status: "refused" | "busy"; reason: string };

export type Download = { status: "downloaded"; bytes: Buffer } | PhotoFailure;

export function isWebp(bytes: Buffer): boolean {
  return (
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP"
  );
}

const imageTypes = new Map<string, (bytes: Buffer) => boolean>([
  ["image/jpeg", (bytes) => bytes.toString("hex", 0, 3) === "ffd8ff"],
  ["image/png", (bytes) => bytes.toString("hex", 0, 8) === "89504e470d0a1a0a"],
  ["image/webp", isWebp],
  ["image/avif", (bytes) => bytes.toString("latin1", 4, 12) === "ftypavif"],
]);

export async function readUpTo(
  body: AsyncIterable<Uint8Array> | null,
  mostBytes: number,
): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body ?? []) {
    size += chunk.length;
    if (size > mostBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function refuse(
  response: Response,
  failure: PhotoFailure,
): Promise<PhotoFailure> {
  await response.body?.cancel();
  return failure;
}

async function readAnswer(response: Response): Promise<Download> {
  const { status } = response;
  if (status !== 200)
    return refuse(response, {
      status: status === 429 || status >= 500 ? "busy" : "refused",
      reason: `status ${status}`,
    });
  const [type = ""] = (response.headers.get("content-type") ?? "").split(";");
  const startsRight = imageTypes.get(type.trim().toLowerCase());
  if (!startsRight)
    return refuse(response, { status: "refused", reason: "type" });
  const bytes = await readUpTo(response.body, photoRules.siteBytes);
  if (!bytes) return { status: "refused", reason: "size" };
  if (!startsRight(bytes)) return { status: "refused", reason: "type" };
  return { status: "downloaded", bytes };
}

export async function downloadPhoto(url: string): Promise<Download> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        accept: [...imageTypes.keys()].join(", "),
        "user-agent": "encaja",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(photoRules.siteTimeMs),
    });
    return await readAnswer(response);
  } catch (error) {
    return { status: "busy", reason: loggableKind(error) };
  }
}
