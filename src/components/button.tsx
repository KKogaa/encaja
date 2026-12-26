import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonKind = "primary" | "secondary" | "danger";

const base =
  "rounded-control flex cursor-pointer items-center justify-center px-5 py-2 text-center text-[1.0625rem] font-bold transition-colors duration-[120ms] motion-reduce:transition-none disabled:cursor-default disabled:border-line disabled:bg-line disabled:text-foreground";

const kinds: Record<ButtonKind, string> = {
  primary:
    "min-h-13 bg-primary text-on-primary not-disabled:hover:bg-primary-hover",
  secondary:
    "min-h-11.5 border-[1.5px] border-primary text-primary not-disabled:hover:bg-primary-tint aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:not-disabled:hover:bg-primary-hover disabled:aria-pressed:bg-line disabled:aria-pressed:text-foreground",
  danger:
    "min-h-13 bg-danger text-on-danger not-disabled:hover:bg-danger-hover",
};

type Look = {
  kind?: ButtonKind;
  compact?: boolean;
  className?: string;
};

function buttonClass({
  kind = "primary",
  compact = false,
  stretch = false,
  className = "",
}: Look & { stretch?: boolean }): string {
  const fitted = stretch ? "w-full" : "w-full md:w-fit md:min-w-65";
  const width = compact ? "shrink-0" : fitted;
  return `${base} ${kinds[kind]} ${width} ${className}`;
}

export function Button({
  kind,
  compact,
  stretch,
  className,
  ...props
}: Look & { stretch?: boolean } & ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={buttonClass({ kind, compact, stretch, className })}
    />
  );
}

export function ButtonLink({
  kind,
  compact,
  className,
  ...props
}: Look & ComponentProps<typeof Link>) {
  return (
    <Link {...props} className={buttonClass({ kind, compact, className })} />
  );
}

export function ButtonAnchor({
  kind,
  compact,
  stretch,
  className,
  ...props
}: Look & { stretch?: boolean } & ComponentProps<"a">) {
  return (
    <a
      {...props}
      className={buttonClass({ kind, compact, stretch, className })}
    />
  );
}
