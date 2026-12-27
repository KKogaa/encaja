import { buttonClass } from "@/components/button";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import type { FactRow } from "./fact-rows";
import type { Listing } from "./schema";

export function SourceLink({
  url,
  tight = false,
}: {
  url: string;
  tight?: boolean;
}) {
  const look = buttonClass({
    kind: "quiet",
    size: "small",
    compact: true,
    className: `-ml-3 inline-flex w-fit ${tight ? "min-h-[31px]! py-0!" : ""}`,
  });
  return (
    <a
      href={url}
      data-compact-target={tight ? 31 : undefined}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={look}
    >
      <Icon name="external" />
      Ver aviso original
    </a>
  );
}

export function ListingFacts({
  rows,
  url,
  note,
  stacked = false,
}: {
  stacked?: boolean;
  rows: FactRow[];
  url?: Listing["source"]["url"];
  note?: string;
}) {
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-line">
        {rows.map(({ label, value, lines, detail, missing }) => (
          <div
            key={label}
            className={stacked ? "py-2" : "flex justify-between gap-4 py-2"}
          >
            <dt className={stacked ? "text-sm text-muted" : "text-muted"}>
              {label}
            </dt>
            <dd
              className={
                missing
                  ? "text-right whitespace-nowrap text-muted italic"
                  : stacked
                    ? "font-semibold wrap-anywhere"
                    : "text-right font-semibold"
              }
            >
              {lines
                ? lines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))
                : value}
              {detail && (
                <span className="block text-sm font-normal text-muted">
                  {detail}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {note && <Hint>{note}</Hint>}
      {url && <SourceLink url={url} />}
    </div>
  );
}
