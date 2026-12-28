import "server-only";
import { AwsClient } from "aws4fetch";
import { photoRules, type PhotoCopies } from "./config";
import { isWebp, readUpTo, refuse, type Download } from "./download-photo";
import { loggableKind } from "./read-view";

type Size = { width: number; bytes: number };

async function readCopy(
  response: Response,
  mostBytes: number,
): Promise<Download> {
  if (response.status !== 200)
    return refuse(response, {
      status: "busy",
      reason: `copy status ${response.status}`,
    });
  const bytes = await readUpTo(response.body, mostBytes);
  if (!bytes) return { status: "refused", reason: "copy weight" };
  if (!isWebp(bytes)) return { status: "refused", reason: "copy type" };
  return { status: "downloaded", bytes };
}

export async function downloadCopy(
  { endpoint, bucket, ...keys }: PhotoCopies,
  copyId: string,
  { width, bytes }: Size,
): Promise<Download> {
  try {
    const reader = new AwsClient({ ...keys, service: "s3", region: "auto" });
    const request = await reader.sign(
      `${endpoint}/${bucket}/${copyId}/${width}.webp`,
    );
    const response = await fetch(request, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(photoRules.siteTimeMs),
    });
    return await readCopy(response, bytes);
  } catch (error) {
    return { status: "busy", reason: `copy ${loggableKind(error)}` };
  }
}
