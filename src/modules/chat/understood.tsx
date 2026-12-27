import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { WaitNotice } from "@/components/notice";
import type { District } from "@/modules/districts/schema";
import { priorityLabels } from "@/modules/needs/labels";
import {
  rows,
  SearchedKindLine,
  type Row,
} from "@/modules/needs/needs-summary";
import type { DraftNeeds } from "@/modules/needs/reading";
import {
  prioritySchema,
  type Priority,
  type SearchNeeds,
} from "@/modules/needs/schema";
import type { UnderstoodState } from "./contract";

const markerLooks: Record<Priority, string> = {
  must: "before:bg-primary",
  nice: "before:border-[1.5px] before:border-primary",
};

function NeedGroup({ priority, items }: { priority: Priority; items: Row[] }) {
  return (
    <div className="space-y-0.5">
      <span className="text-sm text-muted">{priorityLabels[priority]}</span>
      <ul
        aria-label={priorityLabels[priority]}
        className="flex flex-wrap gap-x-4 gap-y-1"
      >
        {items.map(({ label }) => (
          <li
            key={label}
            className={`before:mr-2 before:inline-block before:size-2 before:rotate-45 before:align-[1px] ${markerLooks[priority]}`}
          >
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NeedGroups({
  needs,
  districts,
}: {
  needs: DraftNeeds;
  districts: District[];
}) {
  const all = rows(needs, districts);
  const groups = prioritySchema.options
    .map((priority) => ({
      priority,
      items: all.filter((row) => row.priority === priority),
    }))
    .filter(({ items }) => items.length > 0);

  return (
    <>
      {groups.map((group) => (
        <NeedGroup key={group.priority} {...group} />
      ))}
    </>
  );
}

export function Understood({
  understood,
  districts,
  editHref,
  onEdit,
}: {
  understood: UnderstoodState;
  districts: District[];
  editHref: string;
  onEdit?: () => void;
}) {
  return (
    <Card
      as="section"
      aria-label="Entendimos"
      className="space-y-2 pb-2.5 md:pb-4"
    >
      <div className="-mt-2 flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-sans text-base font-bold tracking-normal">
          Entendimos
        </h2>
        <TextLink href={editHref} layout="standalone" onClick={onEdit}>
          Corregir en el formulario
        </TextLink>
      </div>
      <SearchedKindLine needs={understood.draft} />
      <NeedGroups needs={understood.draft} districts={districts} />
      {understood.uncovered.length > 0 && (
        <WaitNotice role="status">
          Aún no cubrimos: {understood.uncovered.join(", ")}.
        </WaitNotice>
      )}
      {understood.ignored.length > 0 && (
        <WaitNotice role="status">
          No lo tomamos en cuenta: {understood.ignored.join(", ")}.
        </WaitNotice>
      )}
    </Card>
  );
}

export function SavedNeedsCard({
  needs,
  districts,
}: {
  needs: SearchNeeds;
  districts: District[];
}) {
  return (
    <Card as="section" aria-label="Lo que buscas" className="space-y-2">
      <h2 className="font-sans text-base font-bold tracking-normal">
        Lo que buscas
      </h2>
      <SearchedKindLine needs={needs} />
      <NeedGroups needs={needs} districts={districts} />
    </Card>
  );
}
