"use client";

import { Hint } from "@/components/field";
import { Tile } from "@/components/tile";
import { useEffect, useRef, useState } from "react";
import { HomePhoto } from "./home-photo";
import {
  openerClass,
  photoName,
  Shot,
  useViewer,
  type Gallery,
} from "./photo-viewer";

export function TilePhoto({ gallery }: { gallery: Gallery }) {
  const { opener, viewer } = useViewer(gallery);
  const { addresses, home } = gallery;
  const what =
    addresses.length === 1 ? "la foto" : `las ${addresses.length} fotos`;
  return (
    <>
      <button
        type="button"
        aria-label={`Ver ${what} del ${home}`}
        onClick={opener(0)}
        className={`${openerClass} absolute inset-0`}
      >
        <HomePhoto address={addresses[0]!} alt={`Foto del ${home}`} />
      </button>
      {viewer}
    </>
  );
}

function useDetailsOpened() {
  const inside = useRef<HTMLDivElement>(null);
  const [isOpened, setIsOpened] = useState(false);
  useEffect(() => {
    const details = inside.current!.closest("details")!;
    const look = () => setIsOpened((was) => was || details.open);
    look();
    details.addEventListener("toggle", look);
    return () => details.removeEventListener("toggle", look);
  }, []);
  return { inside, isOpened };
}

function Photos({ gallery }: { gallery: Gallery }) {
  const { opener, viewer } = useViewer(gallery);
  const { id, addresses, site } = gallery;
  const isAlone = addresses.length === 1;
  return (
    <>
      <div
        className={
          isAlone
            ? undefined
            : "grid grid-cols-4 gap-0.5 @min-[46rem]:grid-cols-6"
        }
      >
        {addresses.map((address, index) => (
          <button
            key={address}
            type="button"
            aria-label={`Ver la ${photoName(gallery, index, "foto")}`}
            onClick={opener(index)}
            className={`${openerClass} relative w-full ${isAlone ? "aspect-[4/3] @min-[46rem]:w-100" : "aspect-square"}`}
          >
            <Shot
              address={address}
              alt={photoName(gallery, index)}
              sizes={
                isAlone
                  ? "(min-width: 50rem) 25rem, 100vw"
                  : "(min-width: 50rem) 7.5rem, 25vw"
              }
              className={`bg-line ${isAlone ? "object-contain" : "object-cover"}`}
              spare={<Tile id={id} className="size-full" />}
            />
          </button>
        ))}
      </div>
      {site && (
        <Hint className="px-4 pt-1.5 @min-[46rem]:px-5.5">Fotos: {site}</Hint>
      )}
      {viewer}
    </>
  );
}

export function PhotoGrid({ gallery }: { gallery: Gallery }) {
  const { inside, isOpened } = useDetailsOpened();
  return (
    <div ref={inside} className="-mx-4 @min-[46rem]:-ml-5.5">
      {isOpened && <Photos gallery={gallery} />}
    </div>
  );
}
