import { buttonClass } from "@/components/button";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import { TileRows, type TileLaid } from "@/components/tile";
import {
  formatMoney,
  notStated,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { ListingFacts } from "@/modules/listings/listing-facts";
import type { Money } from "@/modules/listings/schema";
import type { ReactNode } from "react";
import { MapLink } from "./map-link";
import type { MapPlace } from "./map-place";
import { TilePhoto } from "./photo-gallery";
import type { Gallery } from "./photo-viewer";
import type { Claim } from "./schema";

export const homeGrid = "grid gap-3 md:grid-cols-2 md:gap-4";
export const hiddenWhenOpen = "group-has-[details[data-why][open]]:hidden";
export const homeTitleClass =
  "text-[1.1875rem] leading-[1.2] md:text-[1.375rem]";
export const homeLineClass = "text-[0.9375rem] leading-snug font-medium";
export const notCalculatedClass = "text-[1.3125rem] text-muted italic";

const diamond =
  "relative pl-5 before:absolute before:top-[0.48em] before:left-0.5 before:size-2 before:rotate-45";

const claimLooks = {
  unknown: {
    box: "rounded-control bg-wait px-3.5 py-3 text-on-wait",
    mark: "before:bg-current",
  },
  tradeoff: { box: "", mark: "before:border-2 before:border-danger" },
  reason: { box: "", mark: "before:bg-primary" },
};

export type DisplayedClaim = { key: string; text: ReactNode };

export function Claims({
  kind,
  title,
  claims,
}: {
  kind: keyof typeof claimLooks;
  title: string;
  claims: (Claim | DisplayedClaim)[];
}) {
  if (claims.length === 0) return null;
  const { box, mark } = claimLooks[kind];
  return (
    <section className={box}>
      <h3>{title}</h3>
      <ul className="mt-0.5 space-y-0.5">
        {claims.map((claim) => {
          const key = "need" in claim ? claim.need : claim.key;
          return (
            <li key={key} className={`${diamond} ${mark}`}>
              {claim.text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PlaceLine({
  address,
  map,
  number,
  sale = false,
  fromStreet = false,
}: {
  address?: string | null;
  map?: MapPlace;
  number?: number;
  sale?: boolean;
  fromStreet?: boolean;
}) {
  const repeatedInQuestions = sale && !address && !map;
  const openOnly = fromStreet && Boolean(address);
  return (
    <>
      <p
        className={`text-[0.9375rem] leading-snug wrap-break-word ${
          openOnly
            ? "hidden group-has-[details[data-why][open]]:block"
            : "line-clamp-2 group-has-[details[data-why][open]]:line-clamp-none"
        } ${repeatedInQuestions ? hiddenWhenOpen : ""}`}
      >
        {address ? (
          <>
            {openOnly ? (
              "Dirección del aviso: "
            ) : (
              <span className="sr-only">Dirección: </span>
            )}
            {address}
          </>
        ) : (
          <>
            Dirección: <span className="text-muted italic">{notStated}</span>
          </>
        )}
      </p>
      {map && (
        <div className="-my-1.5">
          <MapLink map={map} number={number} />
        </div>
      )}
    </>
  );
}

export function SharedBy({
  name,
  seenOn: day,
}: {
  name: string;
  seenOn?: string;
}) {
  const clip = day
    ? ""
    : "truncate group-has-[details[data-why][open]]:whitespace-normal";
  return (
    <Hint className={clip}>
      Compartido por {name}
      {day && (
        <>
          {"\u00a0· "}
          <span className="whitespace-nowrap">
            Visto por última vez el {day}
          </span>
        </>
      )}
    </Hint>
  );
}

export function KindLabel({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <p
      className={`mb-1.5 w-fit rounded px-2 py-0.5 text-sm font-bold ${className}`}
    >
      {children}
    </p>
  );
}

export function Amount({ money, from }: { money: Money; from?: string }) {
  return (
    <span className="block font-display text-[1.625rem] leading-[1.1] font-bold md:text-[2rem]">
      {from && <span className="text-base">{from} </span>}
      {formatMoney({ ...money, amount: Math.round(money.amount) })}
    </span>
  );
}

export function ToConfirm({ children }: { children: ReactNode }) {
  return (
    <p className="w-fit rounded-md bg-wait px-3 py-[5px] text-[0.9375rem] font-semibold text-on-wait">
      {children}
    </p>
  );
}

function HomeTile({
  id,
  number,
  gallery,
  laid,
}: {
  id: string;
  number?: number;
  gallery?: Gallery;
  laid?: TileLaid;
}) {
  const tall = gallery ? "md:group-has-[details[data-why][open]]:h-60" : "";
  return (
    <div className={`relative h-28 shrink-0 overflow-hidden md:h-35 ${tall}`}>
      <TileRows id={id} laid={laid} className="size-full" />
      {gallery && <TilePhoto key={gallery.addresses[0]} gallery={gallery} />}
      {number !== undefined && (
        <span className="pointer-events-none absolute top-0 left-0 z-[2] grid h-10 min-w-10 place-items-center rounded-br-control bg-card font-display text-[1.375rem] font-bold">
          {number}
        </span>
      )}
    </div>
  );
}

export function HomeCard({
  id,
  number,
  gallery,
  laid,
  heading,
  price,
  className = "",
  children,
}: {
  id: string;
  number?: number;
  gallery?: Gallery;
  laid?: TileLaid;
  heading: ReactNode;
  price: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li
      className={`group min-w-0 md:has-[details[data-why][open]]:col-span-2 ${className}`}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-card border-2 border-card bg-card">
        <HomeTile id={id} number={number} gallery={gallery} laid={laid} />
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="flex flex-col gap-1 md:gap-2.5 md:group-has-[details[data-why][open]]:flex-row md:group-has-[details[data-why][open]]:justify-between md:group-has-[details[data-why][open]]:gap-6">
            <div className="min-w-0">{heading}</div>
            {price}
          </div>
          {children}
        </div>
      </div>
    </li>
  );
}

export function HomeDetails({
  label,
  action,
  after,
  children,
}: {
  label: string;
  action?: ReactNode;
  after?: ReactNode;
  children: ReactNode;
}) {
  if (!action) {
    return (
      <details
        data-why
        className="group/why relative mt-auto -mb-1.5 open:pb-14"
      >
        <summary
          className={buttonClass({
            kind: "quiet",
            size: "small",
            className:
              "-mr-3 bottom-0 left-0 list-none group-open/why:absolute [&::-webkit-details-marker]:hidden group-open/why:[&_svg]:rotate-180",
          })}
        >
          <span className="text-left group-open/why:hidden">{label}</span>
          <span className="hidden group-open/why:inline">Ocultar detalles</span>
          <Icon name="chevron-down" />
        </summary>
        <div className="flex flex-col gap-4">{children}</div>
      </details>
    );
  }
  return (
    <div className="mt-auto -mb-1.5 flex flex-col gap-2">
      <div className="relative">
        <details data-why className="group/why relative open:pb-14">
          <summary
            className={buttonClass({
              kind: "quiet",
              size: "small",
              compact: true,
              className:
                "-ml-3 max-w-[calc(100%-7.75rem)] justify-start! list-none group-open/why:absolute group-open/why:bottom-0 group-open/why:left-0 [&::-webkit-details-marker]:hidden group-open/why:[&_svg]:rotate-180",
            })}
          >
            <span className="text-left group-open/why:hidden">{label}</span>
            <span className="hidden group-open/why:inline">
              Ocultar detalles
            </span>
            <Icon name="chevron-down" />
          </summary>
          <div className="flex flex-col gap-4">{children}</div>
        </details>
        <div className="absolute right-0 bottom-0 -mr-3 flex min-h-11.5 items-center">
          {action}
        </div>
      </div>
      {after}
    </div>
  );
}

export function WhyColumns({
  claims,
  facts,
}: {
  claims: ReactNode;
  facts: ReactNode;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-[1.2fr_1fr] md:gap-8">
      <div className="flex flex-col gap-4 empty:hidden">{claims}</div>
      {facts}
    </div>
  );
}

export function AdvertFacts({
  asked,
  others,
}: {
  asked: FactRow[];
  others: FactRow[];
}) {
  return (
    <section>
      <h3>Datos del aviso</h3>
      <ListingFacts rows={asked} />
      {others.length > 0 && (
        <details className="group/more flex flex-col">
          <summary
            className={buttonClass({
              kind: "quiet",
              size: "small",
              className:
                "list-none [&::-webkit-details-marker]:hidden group-open/more:[&_svg]:rotate-180",
            })}
          >
            Ver más datos
            <Icon name="chevron-down" />
          </summary>
          <ListingFacts rows={others} />
        </details>
      )}
    </section>
  );
}
