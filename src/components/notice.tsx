import type { ComponentProps } from "react";

const box = "rounded-control px-3.5 py-2.5";

export const errorLook =
  "border-l-4 border-danger bg-danger-tint font-semibold text-foreground";

export const waitLook = "bg-wait font-semibold text-on-wait";

export const errorClass = `${box} ${errorLook}`;

export const waitClass = `${box} ${waitLook}`;

export function WaitNotice({
  className = "",
  ...props
}: ComponentProps<"div">) {
  return <div {...props} className={`${waitClass} ${className}`} />;
}

export function ErrorNotice(props: Omit<ComponentProps<"div">, "className">) {
  return <div role="alert" {...props} className={errorClass} />;
}
