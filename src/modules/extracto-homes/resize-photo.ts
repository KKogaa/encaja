import "server-only";
import sharp, { type Metadata } from "sharp";
import { photoRules } from "./config";
import type { PhotoFailure } from "./download-photo";

type Size = { width: number; bytes: number };

export type Resized = { status: "resized"; bytes: Buffer } | PhotoFailure;

function hasTooManyPixels({ width, height }: Metadata): boolean {
  const { sidePixels, totalPixels } = photoRules;
  return Math.max(width, height) > sidePixels || width * height > totalPixels;
}

async function toSize(original: Buffer, size: Size): Promise<Resized> {
  const image = sharp(original);
  if (hasTooManyPixels(await image.metadata()))
    return { status: "refused", reason: "pixels" };
  image.autoOrient().resize({ width: size.width, withoutEnlargement: true });
  for (const quality of photoRules.qualities) {
    const bytes = await image.clone().webp({ quality }).toBuffer();
    if (bytes.length <= size.bytes) return { status: "resized", bytes };
  }
  return { status: "refused", reason: "weight" };
}

export async function resizePhoto(
  original: Buffer,
  size: Size,
): Promise<Resized> {
  try {
    return await toSize(original, size);
  } catch {
    return { status: "refused", reason: "unreadable" };
  }
}
