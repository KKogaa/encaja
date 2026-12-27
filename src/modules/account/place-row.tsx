import Link from "next/link";
import { PlaceTile } from "@/components/tile";
import type { ComponentProps } from "react";

export function PlaceRow({
  place,
  href,
  name,
  detail,
}: {
  place: ComponentProps<typeof PlaceTile>["place"];
  href: string;
  name: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-18 items-center gap-3.5 overflow-hidden rounded-card bg-card"
    >
      <PlaceTile place={place} className="w-18 shrink-0 self-stretch" />
      <span className="min-w-0 py-2 pr-3">
        <span className="block font-semibold underline-offset-4 group-hover:underline">
          {name}
        </span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
    </Link>
  );
}
