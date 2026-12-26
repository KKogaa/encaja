import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { errorLook, waitLook } from "@/components/notice";
import { TileArt, colourways } from "@/components/tile";

type Tone = "plain" | "past" | "wait" | "error";

const looks: Record<Tone, string> = {
  plain: "rounded-bl-card bg-card",
  past: "rounded-bl-card bg-card text-muted",
  wait: `rounded-bl-card ${waitLook}`,
  error: `rounded-bl-[4px] ${errorLook}`,
};

export function Bubble({
  as: Tag = "p",
  tone = "plain",
  className = "",
  ...props
}: ComponentPropsWithoutRef<"div"> & { as?: "p" | "div"; tone?: Tone }) {
  return (
    <Tag
      className={`max-w-[88%] self-start rounded-tl-[4px] rounded-r-card px-3.5 py-2.5 md:max-w-[70%] ${looks[tone]} ${className}`}
      {...props}
    />
  );
}

export function EncajaMessage({
  continues = false,
  children,
}: {
  continues?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 md:gap-3">
      {!continues && (
        <p className="mt-1.5 flex items-center gap-2 text-sm font-bold text-muted">
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="size-5.5 rounded-[4px]"
          >
            <TileArt motif="petal" colors={colourways[0]} />
          </svg>
          encaja
        </p>
      )}
      {children}
    </div>
  );
}

export function VisitorMessage({
  text,
  scrollTo,
}: {
  text: string;
  scrollTo?: "start" | "nearest";
}) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (scrollTo)
      ref.current?.scrollIntoView?.({ block: scrollTo, behavior: "instant" });
  }, [scrollTo, text]);

  return (
    <p
      ref={ref}
      className="max-w-[88%] scroll-mt-3 scroll-mb-48 self-end rounded-t-card rounded-br-[4px] rounded-bl-card bg-primary px-3.5 py-2.5 text-on-primary md:max-w-[70%]"
    >
      <span className="sr-only">Tú: </span>
      {text}
    </p>
  );
}
