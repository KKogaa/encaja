import type { ComponentProps, ReactNode } from "react";

const column = "mx-auto w-full max-w-[57.75rem] px-5 md:px-8";

export function Page({
  title,
  intro,
  action,
  overlap = false,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  action?: ReactNode;
  overlap?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <div className="on-band bg-band pt-4.5 pb-14 text-on-band md:pt-7 md:pb-18">
        <div
          className={`${column} flex flex-col gap-2.5 md:flex-row md:items-end md:justify-between md:gap-5`}
        >
          <div className="space-y-2.5">
            {title}
            {intro && <p className="max-w-160">{intro}</p>}
          </div>
          {action}
        </div>
      </div>
      <div
        className={`${column} flex-1 space-y-6 pb-8 ${overlap ? "relative -mt-8 md:-mt-10" : "pt-6"}`}
      >
        {children}
      </div>
    </main>
  );
}

export function PageTitle(props: ComponentProps<"h1">) {
  return <h1 {...props} />;
}
