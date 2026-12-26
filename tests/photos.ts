import { createHash } from "node:crypto";
import sharp from "sharp";

export function idOf(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

export function picture(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: "#7a9e7e" },
  });
}

export function noisyPicture(width: number, height: number, sigma: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "black",
      noise: { type: "gaussian", mean: 128, sigma },
    },
  });
}
