import Link from "next/link";
import type { ComponentProps } from "react";

export const linkClass =
  "font-semibold text-primary underline underline-offset-4 hover:decoration-2";

export const summaryClass = `${linkClass} cursor-pointer py-3`;

export const disclosureClass = `${summaryClass} block w-fit list-none [&::-webkit-details-marker]:hidden`;

const layouts = {
  inline: "py-3.5",
  standalone: "inline-flex min-h-11 items-center",
  centered: "flex min-h-11 items-center justify-center md:justify-start",
};

type Look = { layout?: keyof typeof layouts; className?: string };

function lookClass({ layout = "inline", className = "" }: Look): string {
  return `${linkClass} ${layouts[layout]} ${className}`;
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
  return (
    <button
      {...props}
      className={`cursor-pointer disabled:cursor-default disabled:text-muted ${lookClass({ layout, className })}`}
    />
  );
}
