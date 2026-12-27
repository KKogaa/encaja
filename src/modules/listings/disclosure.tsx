import type { ReactNode } from "react";
import { Icon } from "@/components/icon";

export function Disclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold group-open:text-primary [&::-webkit-details-marker]:hidden">
        {title}
        <span className="group-open:rotate-180">
          <Icon name="chevron-down" />
        </span>
      </summary>
      {children}
    </details>
  );
}
