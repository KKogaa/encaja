"use client";

import { usePathname } from "next/navigation";
import { StartFloor } from "./start-floor";

export function FooterFloor() {
  if (usePathname() === "/") return null;
  return (
    <div data-footer-floor className="-mb-10">
      <StartFloor still className="block h-30 w-full" />
    </div>
  );
}
