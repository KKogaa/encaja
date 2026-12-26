import type { ComponentProps, ReactNode } from "react";

export function Page({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[57.75rem] flex-1 space-y-6 px-5 py-8 md:px-8">
      {children}
    </main>
  );
}

export function PageTitle(props: ComponentProps<"h1">) {
  return <h1 {...props} />;
}
