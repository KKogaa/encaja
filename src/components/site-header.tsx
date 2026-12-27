"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/button";
import { PhoneMenu, type Place } from "@/components/phone-menu";
import { TileArt, colourways } from "@/components/tile";

const places: Place[] = [
  { href: "/", label: "Buscar", icon: "search" },
  { href: "/opciones", label: "Opciones", icon: "list" },
  { href: "/necesidades", label: "Necesidades", icon: "pencil" },
];
const ownAlerts: Place = { href: "/alertas", label: "Alertas", icon: "bell" };
const ownPlaces: Place[] = [
  { href: "/avisos", label: "Tus avisos", icon: "plus" },
  { href: "/comparar", label: "Comparar", icon: "compare" },
];
const assistant: Place = {
  href: "/conectar",
  label: "Conectar IA",
  icon: "plug",
  spokenLabel: "Conectar IA: Agregar a Claude o ChatGPT",
};

function currentOn(path: string, href: string) {
  return path === href ? "page" : undefined;
}

export function SiteHeader({
  state,
  connect,
  alerts,
  signIn,
  signOut,
}: {
  state: "in" | "out" | "off";
  connect: boolean;
  alerts: boolean;
  signIn?: ReactNode;
  signOut?: { bar: ReactNode; menu: ReactNode };
}) {
  const path = usePathname();
  const isIn = state === "in";
  const barPlaces = alerts ? [...places, ownAlerts] : places;
  const menuPlaces = connect ? [...ownPlaces, assistant] : ownPlaces;
  return (
    <header className="on-band relative z-20 bg-band text-on-band">
      <div className="mx-auto flex min-h-16 w-full max-w-[57.75rem] items-center gap-x-2 px-5 max-[360px]:flex-wrap md:px-8 bar:gap-x-1.5">
        <div className="mr-auto flex min-h-16 items-center gap-5.5">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2.25 font-display text-2xl font-bold tracking-tight"
          >
            <svg viewBox="0 0 100 100" aria-hidden="true" className="size-7">
              <TileArt motif="petal" colors={colourways[0]} />
            </svg>
            encaja
          </Link>
          {isIn && (
            <nav aria-label="Principal" className="flex max-bar:hidden">
              {barPlaces.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={currentOn(path, href)}
                  className="relative flex min-h-11 items-center rounded-control px-2.5 font-semibold transition-colors duration-[120ms] motion-reduce:transition-none after:absolute after:inset-x-2.5 after:bottom-1.25 after:h-0.75 after:rounded-xs not-aria-[current=page]:hover:bg-on-band/12 aria-[current=page]:bg-on-band/17 aria-[current=page]:after:bg-focus"
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {connect && (
          <div
            className={
              isIn
                ? "max-bar:hidden"
                : "max-[360px]:order-1 max-[360px]:flex max-[360px]:basis-full max-[360px]:justify-end max-[360px]:pb-2"
            }
          >
            <ButtonLink
              href={assistant.href}
              kind="band"
              size="small"
              compact
              aria-label={assistant.spokenLabel}
              aria-current={currentOn(path, assistant.href)}
              className="whitespace-nowrap"
            >
              {assistant.label}
            </ButtonLink>
          </div>
        )}
        {state === "out" && signIn}
        {isIn && (
          <>
            <ButtonLink
              href="/cuenta"
              kind="band"
              size="small"
              compact
              icon="person"
              aria-current={currentOn(path, "/cuenta")}
              className="whitespace-nowrap"
            >
              <span className="max-[340px]:sr-only">Mi cuenta</span>
            </ButtonLink>
            <div className="max-bar:hidden">{signOut?.bar}</div>
            <PhoneMenu
              path={path}
              groups={[barPlaces, menuPlaces]}
              signOut={signOut?.menu}
            />
          </>
        )}
      </div>
    </header>
  );
}
