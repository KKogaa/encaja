import type { ComponentProps } from "react";

export function Card({
  as: Tag = "div",
  className = "",
  ...props
}: ComponentProps<"div"> & { as?: "div" | "section" }) {
  return (
    <Tag
      {...props}
      className={`rounded-card bg-card p-4 md:p-5.5 ${className}`}
    />
  );
}
