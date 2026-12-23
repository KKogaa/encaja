import type { Described } from "./describe-needs";

export function DescribedNotes({ text, reading }: Described) {
  if (!text.trim()) return null;
  return (
    <div className="space-y-2">
      <blockquote className="border-l-4 border-current/30 pl-3">
        {text}
      </blockquote>
      {reading && <p role="status">Revisa y guarda.</p>}
      {!!reading?.uncovered.length && (
        <p role="alert">Aún no cubrimos: {reading.uncovered.join(", ")}.</p>
      )}
      {!!reading?.ignored.length && (
        <p role="alert">
          No lo tomamos en cuenta: {reading.ignored.join(", ")}.
        </p>
      )}
    </div>
  );
}
