import Link from "next/link";
import type { ComponentProps } from "react";
import { buttonClass } from "./button";

export const linkClass =
  "font-semibold text-primary underline decoration-2 underline-offset-4 hover:decoration-3";

export const summaryClass = `${linkClass} cursor-pointer py-3`;

export const disclosureClass = `${summaryClass} block w-fit list-none [&::-webkit-details-marker]:hidden`;

const quiet = (className: string) =>
  buttonClass({ kind: "quiet", compact: true, className });

const layouts = {
  inline: `${linkClass} py-3.5`,
  standalone: quiet("-ml-3 inline-flex w-fit"),
  centered: quiet("w-full md:-ml-3 md:w-fit"),
};

type Look = { layout?: keyof typeof layouts; className?: string };

function lookClass({ layout = "inline", className = "" }: Look): string {
  return `${layouts[layout]} ${className}`;
}

export function TextLink({
  layout,
  className,
  ...props
}: Look & ComponentProps<typeof Link>) {
  return <Link {...props} className={lookClass({ layout, className })} />;
}

export function TextButton({
  layout = "standalone",
  className,
  ...props
}: Look & ComponentProps<"button">) {
  return <button {...props} className={lookClass({ layout, className })} />;
}
