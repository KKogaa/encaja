import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export type ButtonKind =
  "primary" | "secondary" | "quiet" | "band" | "danger" | "danger-quiet";

const base =
  "rounded-control flex cursor-pointer items-center justify-center gap-2 border-[1.5px] text-center font-bold transition-colors duration-[120ms] motion-reduce:transition-none disabled:cursor-default aria-busy:shadow-none [&:disabled:not([aria-busy])]:border-line [&:disabled:not([aria-busy])]:bg-transparent [&:disabled:not([aria-busy])]:text-muted [&:disabled:not([aria-busy])]:shadow-none";

const sizes = {
  normal: "min-h-13 py-2 text-[1.0625rem]",
  small: "min-h-11.5 py-1.5 text-base",
};

const kinds: Record<ButtonKind, string> = {
  primary:
    "border-action-edge bg-action text-on-action shadow-[inset_0_-4px_0_var(--page-action-edge)] not-disabled:hover:bg-action-hover not-disabled:active:bg-action-pressed not-disabled:active:shadow-none",
  secondary:
    "border-muted bg-card text-foreground shadow-[inset_0_-4px_0_var(--page-muted)] not-disabled:hover:bg-tint not-disabled:active:bg-tint-strong not-disabled:active:shadow-none aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:shadow-none aria-pressed:not-disabled:hover:bg-primary-hover [&:disabled:not([aria-busy])[aria-pressed=true]]:bg-tint-strong [&:disabled:not([aria-busy])[aria-pressed=true]]:text-foreground",
  quiet:
    "border-transparent text-primary not-disabled:hover:bg-tint-strong not-disabled:active:bg-quiet-pressed in-[.on-band]:text-on-band in-[.on-band]:not-disabled:hover:bg-on-band/12 in-[.on-band]:not-disabled:active:bg-on-band/17 [&:disabled:not([aria-busy])]:border-transparent",
  band: "border-on-band/63 text-on-band not-aria-[current=page]:hover:bg-on-band/12 not-aria-[current=page]:active:bg-on-band/17 aria-[current=page]:border-on-band aria-[current=page]:bg-on-band aria-[current=page]:text-[#17594a]",
  danger:
    "border-danger bg-danger text-on-danger shadow-[inset_0_-4px_0_var(--page-danger-edge)] not-disabled:hover:bg-danger-hover not-disabled:active:bg-danger-pressed not-disabled:active:shadow-none",
  "danger-quiet":
    "border-transparent text-danger not-disabled:hover:bg-danger-tint not-disabled:active:bg-danger-quiet-pressed [&:disabled:not([aria-busy])]:border-transparent",
};

type Look = {
  kind?: ButtonKind;
  size?: keyof typeof sizes;
  compact?: boolean;
  icon?: IconName;
  className?: string;
};

export function buttonClass({
  kind = "primary",
  size = "normal",
  compact = false,
  stretch = false,
  className = "",
}: Look & { stretch?: boolean }): string {
  const isQuiet = kind === "quiet" || kind === "danger-quiet";
  const sides = isQuiet ? "px-3" : size === "small" ? "px-3.5" : "px-5";
  const fitted = isQuiet ? "-ml-3 w-fit" : "w-full md:w-fit md:min-w-60";
  const width = compact ? "shrink-0" : stretch ? "w-full" : fitted;
  return `${base} ${sizes[size]} ${sides} ${kinds[kind]} ${width} ${className}`;
}

export const sendButtonClass =
  "grid size-13 shrink-0 cursor-pointer place-items-center rounded-control border-[1.5px] border-action-edge bg-action text-on-action shadow-[inset_0_-4px_0_var(--page-action-edge)] transition-colors duration-[120ms] motion-reduce:transition-none not-disabled:hover:bg-action-hover not-disabled:active:bg-action-pressed not-disabled:active:shadow-none disabled:cursor-default disabled:border-line disabled:bg-transparent disabled:text-muted disabled:shadow-none";

export function BusyDiamond({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`busy-diamond size-4.5 shrink-0 ${className}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M10 0 20 10 10 20 0 10Z" opacity=".35" />
      <path d="M10 0 20 10H10Z" />
    </svg>
  );
}

function content(children: ReactNode, icon?: IconName) {
  return (
    <>
      {icon && <Icon name={icon} />}
      {children}
    </>
  );
}

export function Button({
  kind,
  size,
  compact,
  stretch,
  icon,
  className,
  busy = false,
  disabled,
  children,
  ...props
}: Look & { stretch?: boolean; busy?: boolean } & ComponentProps<"button">) {
  return (
    <button
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={buttonClass({ kind, size, compact, stretch, className })}
    >
      {busy && <BusyDiamond />}
      {content(children, busy ? undefined : icon)}
    </button>
  );
}

export function ButtonLink({
  kind,
  size,
  compact,
  icon,
  className,
  children,
  ...props
}: Look & ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={buttonClass({ kind, size, compact, className })}
    >
      {content(children, icon)}
    </Link>
  );
}

export function ButtonAnchor({
  kind,
  size,
  compact,
  stretch,
  icon,
  className,
  children,
  ...props
}: Look & { stretch?: boolean } & ComponentProps<"a">) {
  return (
    <a
      {...props}
      className={buttonClass({ kind, size, compact, stretch, className })}
    >
      {content(children, icon)}
    </a>
  );
}
