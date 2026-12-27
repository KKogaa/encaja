import { Card } from "@/components/card";
import { WaitNotice } from "@/components/notice";
import type { Described } from "./described-storage";

export function DescribedNotes({ text, reading }: Described) {
  if (!text.trim()) return null;
  return (
    <Card className="space-y-2">
      <blockquote className="border-l-4 border-line pl-3">{text}</blockquote>
      {reading && <p role="status">Revisa y guarda.</p>}
      {!!reading?.uncovered.length && (
        <WaitNotice role="alert">
          Aún no cubrimos: {reading.uncovered.join(", ")}.
        </WaitNotice>
      )}
      {!!reading?.ignored.length && (
        <WaitNotice role="alert">
          No lo tomamos en cuenta: {reading.ignored.join(", ")}.
        </WaitNotice>
      )}
    </Card>
  );
}
