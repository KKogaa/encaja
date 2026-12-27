"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Button } from "./button";
import { Icon, type IconName } from "./icon";

export type Place = {
  href: string;
  label: string;
  icon: IconName;
  spokenLabel?: string;
};

export const menuRowClass =
  "flex min-h-13 w-full cursor-pointer items-center gap-3.5 rounded-control px-3 text-[1.0625rem] font-semibold transition-colors duration-[120ms] hover:bg-tint motion-reduce:transition-none aria-[current=page]:bg-tint-strong [&>svg]:text-primary";

const menuId = "phone-menu";
const fullBar = "(width >= 56.25rem)";

function pageBehind(header: Element | null | undefined): Element[] {
  return Array.from(header?.parentElement?.children ?? []).filter(
    (part) => part !== header && !part.hasAttribute("inert"),
  );
}

export function PhoneMenu({
  path,
  groups,
  signOut,
}: {
  path: string;
  groups: Place[][];
  signOut: ReactNode;
}) {
  const [openOn, setOpenOn] = useState<string>();
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const isOpen = openOn === path;
  if (openOn !== undefined && !isOpen) setOpenOn(undefined);

  function close() {
    setOpenOn(undefined);
    button.current?.focus();
  }

  function closeOnRow({ target }: MouseEvent) {
    if (target instanceof Element && target.closest("a, button")) close();
  }

  useEffect(() => {
    if (!isOpen) return;
    const header = button.current?.closest("header");
    const behind = pageBehind(header);
    behind.forEach((part) => part.setAttribute("inert", ""));
    sheet.current?.querySelector("a")?.focus();

    function closeOnEscape({ key }: KeyboardEvent) {
      if (key === "Escape") close();
    }
    function closeOutside({ target }: Event) {
      const isInside = [button, sheet].some(({ current }) =>
        current?.contains(target as Node),
      );
      if (!isInside) close();
    }
    const wide = window.matchMedia?.(fullBar);
    header?.addEventListener("click", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    wide?.addEventListener("change", close);
    return () => {
      behind.forEach((part) => part.removeAttribute("inert"));
      header?.removeEventListener("click", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      wide?.removeEventListener("change", close);
    };
  }, [isOpen]);

  return (
    <>
      <Button
        ref={button}
        type="button"
        kind="band"
        size="small"
        compact
        icon={isOpen ? "close" : "menu"}
        aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={isOpen ? close : () => setOpenOn(path)}
        className="w-11.5 px-0! bar:hidden"
      />
      {isOpen && (
        <>
          <div
            data-scrim
            className="absolute inset-x-0 top-full h-dvh bg-scrim bar:hidden"
          />
          <nav
            ref={sheet}
            id={menuId}
            aria-label="Menú"
            onClick={closeOnRow}
            className="on-card absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-b-card bg-card px-5 pt-1 pb-3 text-foreground bar:hidden"
          >
            {groups.map((places) => (
              <MenuGroup key={places[0]?.href}>
                {places.map(({ href, label, icon, spokenLabel }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-label={spokenLabel}
                      aria-current={href === path ? "page" : undefined}
                      className={menuRowClass}
                    >
                      <Icon name={icon} />
                      {label}
                      {href === path && (
                        <span className="ml-auto size-3 rotate-45 scale-80 bg-primary" />
                      )}
                    </Link>
                  </li>
                ))}
              </MenuGroup>
            ))}
            <MenuGroup>
              <li>{signOut}</li>
            </MenuGroup>
          </nav>
        </>
      )}
    </>
  );
}

function MenuGroup({ children }: { children: ReactNode }) {
  return (
    <ul className="not-first:mt-1 not-first:border-t not-first:border-line not-first:pt-1 *:-mx-3">
      {children}
    </ul>
  );
}
