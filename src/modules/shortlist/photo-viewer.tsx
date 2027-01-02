"use client";

import { Button } from "@/components/button";
import { Hint } from "@/components/field";
import { AdvertList, SourceLink } from "@/modules/listings/listing-facts";
import type { Advert } from "@/modules/listings/schema";
import { SaveButton, SaveOutcomeNote } from "@/modules/saved-homes/save-button";
import type { SavedSummary } from "@/modules/saved-homes/schema";
import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { addressFor } from "./home-photo";
import { matchConfig } from "./match-config";
import type { HomePhotos } from "./schema";

function sharpAddressFor(photo: { src: string; width: number }) {
  const { screen, width } = matchConfig.widePhoto;
  const isWide = window.matchMedia?.(screen).matches;
  return addressFor(isWide ? { src: photo.src, width } : photo);
}

export type Gallery = {
  id: string;
  district: string;
  home: string;
  addresses: string[];
  site?: string;
  url: string | null;
  adverts?: Advert[];
  save?: SavedSummary;
};

export function galleryOf(
  { first, rest = [], site }: HomePhotos,
  home: Omit<Gallery, "addresses" | "site">,
): Gallery {
  return { ...home, addresses: [first, ...rest], site };
}

export const openerClass =
  "block cursor-pointer focus-visible:z-[3] focus-visible:-outline-offset-[3px]";

export function photoName(
  { addresses, home }: Gallery,
  index: number,
  noun = "Foto",
) {
  return `${noun} ${index + 1} de ${addresses.length} del ${home}`;
}

export function Shot({
  address,
  alt,
  sizes,
  className,
  spare,
  loader = addressFor,
}: {
  address: string;
  alt: string;
  sizes: string;
  className: string;
  spare: ReactNode;
  loader?: typeof addressFor;
}) {
  const [hasFailed, setHasFailed] = useState(false);
  if (hasFailed) return spare;
  return (
    <Image
      src={address}
      loader={loader}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      onError={() => setHasFailed(true)}
    />
  );
}

function Slide({ address, alt }: { address: string; alt: string }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Shot
      key={attempt}
      address={address}
      alt={alt}
      sizes="100vw"
      loader={sharpAddressFor}
      className="object-contain"
      spare={
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-card p-5 text-center">
          <p className="font-semibold">No pudimos cargar esta foto.</p>
          <Button
            type="button"
            kind="quiet"
            size="small"
            compact
            icon="restart"
            onClick={() => setAttempt(attempt + 1)}
          >
            Reintentar
          </Button>
        </div>
      }
    />
  );
}

function Arrow({
  label,
  path,
  isAtEnd,
  onClick,
}: {
  label: string;
  path: string;
  isAtEnd: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={isAtEnd}
      onClick={onClick}
      className="grid size-13 cursor-pointer place-items-center rounded-control border-[1.5px] border-primary text-primary aria-disabled:cursor-default aria-disabled:border-line aria-disabled:text-muted"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="square"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

function Thumbnails({
  gallery,
  at,
  onPick,
}: {
  gallery: Gallery;
  at: number;
  onPick: (index: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.children[at]?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div
      ref={strip}
      className="grid flex-1 auto-rows-min grid-cols-6 content-start gap-0.5 overflow-y-auto md:grid-cols-3 md:bg-card"
    >
      {gallery.addresses.map((address, index) => (
        <button
          key={address}
          type="button"
          aria-label={`Ver la ${photoName(gallery, index, "foto")}`}
          aria-current={index === at || undefined}
          onClick={() => onPick(index)}
          className="group/thumb relative aspect-square w-full cursor-pointer focus-visible:bg-(--page-focus) aria-current:bg-primary"
        >
          <span className="absolute inset-0 bg-line group-focus-visible/thumb:[clip-path:inset(4px)] group-aria-current/thumb:[clip-path:inset(4px)]">
            <Shot
              address={address}
              alt=""
              sizes="(min-width: 50rem) 7rem, 17vw"
              className="object-cover"
              spare={null}
            />
          </span>
        </button>
      ))}
    </div>
  );
}

function motionTo(jump: number): ScrollBehavior {
  const isStill = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  return isStill || Math.abs(jump) > 1 ? "instant" : "smooth";
}

function PhotoViewer({
  gallery,
  start,
  onClose,
}: {
  gallery: Gallery;
  start: number;
  onClose: () => void;
}) {
  const { addresses, district, home, site, url, adverts, save } = gallery;
  const [at, setAt] = useState(start);
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const settling = useRef<number>(undefined);
  const last = addresses.length - 1;
  const hasSeveral = last > 0;

  useLayoutEffect(() => {
    const row = track.current!;
    dialog.current!.showModal();
    row.scrollTo?.({ left: start * row.clientWidth, behavior: "instant" });
    row.focus({ preventScroll: true });
    return () => window.clearTimeout(settling.current);
  }, [start]);

  function go(index: number) {
    const to = Math.max(0, Math.min(last, index));
    const row = track.current!;
    row.scrollTo?.({
      left: to * row.clientWidth,
      behavior: motionTo(to - at),
    });
    setAt(to);
  }

  function follow() {
    window.clearTimeout(settling.current);
    settling.current = window.setTimeout(() => {
      const { scrollLeft, clientWidth } = track.current!;
      if (clientWidth) setAt(Math.round(scrollLeft / clientWidth));
    }, matchConfig.photoScrollSettleMs);
  }

  function steer(event: KeyboardEvent) {
    const to = new Map([
      ["ArrowLeft", at - 1],
      ["ArrowRight", at + 1],
      ["Home", 0],
      ["End", last],
    ]).get(event.key);
    if (to === undefined || event.altKey || event.metaKey) return;
    event.preventDefault();
    go(to);
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Fotos del ${home}`}
      onClose={onClose}
      onKeyDown={steer}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-background text-foreground backdrop:bg-background"
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line bg-card px-5 md:px-8">
          <p className="min-w-0 truncate font-display text-lg font-bold">
            {district}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            {save && <SaveButton id={gallery.id} title={home} home={save} />}
            <Button
              type="button"
              kind="quiet"
              size="small"
              compact
              icon="close"
              className="-mr-3"
              onClick={() => dialog.current!.close()}
            >
              Cerrar
            </Button>
          </div>
        </div>
        <SaveOutcomeNote
          id={gallery.id}
          className="border-b border-line bg-card px-5 py-2 md:px-8"
        />
        <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col md:min-h-0">
            <div
              ref={track}
              tabIndex={0}
              role="group"
              aria-label="Fotos del depa"
              onScroll={follow}
              className="relative flex aspect-[4/3] max-h-[60dvh] w-full shrink-0 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] md:aspect-auto md:max-h-none md:min-h-0 md:flex-1 md:shrink"
            >
              {addresses.map((address, index) => (
                <div
                  key={address}
                  inert={index !== at}
                  className="relative h-full w-full shrink-0 snap-start snap-always"
                >
                  <Slide address={address} alt={photoName(gallery, index)} />
                </div>
              ))}
            </div>
            <div
              className={`flex items-center gap-3 px-5 py-3 md:px-8 ${hasSeveral ? "justify-between" : "justify-center"}`}
            >
              {hasSeveral && (
                <Arrow
                  label="Foto anterior"
                  path="M15 5L8 12l7 7"
                  isAtEnd={at === 0}
                  onClick={() => go(at - 1)}
                />
              )}
              <div className="text-center">
                <p role="status" className="font-semibold tabular-nums">
                  Foto {at + 1} de {addresses.length}
                </p>
                {site && (
                  <>
                    <Hint>Fotos: {site}</Hint>
                    {url && !adverts && <SourceLink url={url} tight />}
                  </>
                )}
              </div>
              {hasSeveral && (
                <Arrow
                  label="Foto siguiente"
                  path="M9 5l7 7-7 7"
                  isAtEnd={at === last}
                  onClick={() => go(at + 1)}
                />
              )}
            </div>
          </div>
          {(hasSeveral || adverts) && (
            <div className="flex min-h-0 flex-1 flex-col">
              {hasSeveral && (
                <Thumbnails gallery={gallery} at={at} onPick={go} />
              )}
              {adverts && (
                <AdvertList
                  adverts={adverts}
                  className="mt-auto max-w-none! shrink-0 border-t border-line bg-card px-5 py-3 md:px-4"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function useViewer(gallery: Gallery) {
  const [opened, setOpened] = useState<{ start: number; from: HTMLElement }>();
  const opener = (start: number) => (event: MouseEvent<HTMLElement>) =>
    setOpened({ start, from: event.currentTarget });
  const viewer = opened && (
    <PhotoViewer
      gallery={gallery}
      start={opened.start}
      onClose={() => {
        setOpened(undefined);
        opened.from.focus({ preventScroll: true });
      }}
    />
  );
  return { opener, viewer };
}
