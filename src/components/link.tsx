import Link from "next/link";
import type { ComponentProps } from "react";

export const linkClass =
  "font-semibold text-primary underline decoration-2 underline-offset-4 hover:decoration-3";

export const summaryClass = `${linkClass} cursor-pointer py-3`;

export const disclosureClass = `${summaryClass} block w-fit list-none [&::-webkit-details-marker]:hidden`;

export function TextLink({
  className = "",
  ...props
}: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${linkClass} py-3.5 ${className}`} />;
}
