import type { ReactNode } from "react";

export function StickyBar({
  wide = false,
  children,
}: {
  wide?: boolean;
  children: ReactNode;
}) {
  const desktop = wide
    ? "md:-mx-8 md:px-8"
    : "md:mx-0 md:rounded-t-card md:px-5.5";
  return (
    <div
      className={`sticky bottom-0 -mx-5 space-y-2 border-t border-line bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] ${desktop}`}
    >
      {children}
    </div>
  );
}
