"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { useEffect, useState } from "react";
import { matchConfig } from "./match-config";

export const addressFor = ({ src, width }: ImageLoaderProps) =>
  `${src}/${width}`;

export function HomePhoto({ address, alt }: { address: string; alt: string }) {
  const [isLate, setIsLate] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    const wait = setTimeout(() => setIsLate(true), matchConfig.photoPatienceMs);
    return () => clearTimeout(wait);
  }, []);
  if (hasFailed) return null;
  return (
    <Image
      src={address}
      loader={addressFor}
      alt={alt}
      fill
      sizes="(min-width: 50rem) 20rem, 5.5rem"
      className={`object-cover ${isLate ? "" : "bg-line"}`}
      onError={() => setHasFailed(true)}
    />
  );
}
