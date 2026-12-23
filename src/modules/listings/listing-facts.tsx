import type { FactRow } from "./fact-rows";
import type { Listing } from "./schema";

export function SourceLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-block underline"
    >
      Ver aviso original
    </a>
  );
}

export function ListingFacts({
  rows,
  url,
  note,
}: {
  rows: FactRow[];
  url?: Listing["source"]["url"];
  note?: string;
}) {
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-current/15">
        {rows.map(({ label, value, missing }) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt>{label}</dt>
            <dd
              className={
                missing ? "text-right italic" : "text-right font-semibold"
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {note && <p className="text-sm">{note}</p>}
      {url && <SourceLink url={url} />}
    </div>
  );
}
