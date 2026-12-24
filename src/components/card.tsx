import type { ComponentProps } from "react";

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={`rounded-card bg-card p-4 md:p-5.5 ${className}`}
    />
  );
}
