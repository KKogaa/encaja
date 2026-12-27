import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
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
  nice: "",
};

function NeedGroup({ priority, items }: { priority: Priority; items: Row[] }) {
  return (
    <div className="space-y-1">
      <span className="text-sm text-muted">{priorityLabels[priority]}</span>
      <ul aria-label={priorityLabels[priority]} className="space-y-1">
        {items.map(({ label }) => (
          <li
            key={label}
            className={`flex items-center gap-2.5 before:size-2.5 before:shrink-0 before:rotate-45 before:border-[1.5px] before:border-primary ${markerLooks[priority]}`}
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
      className="space-y-2 pb-3 md:pb-4"
    >
      <div className="-mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-[1.0625rem]">Entendimos</h2>
        <ButtonLink
          href={editHref}
          kind="quiet"
          size="small"
          compact
          icon="pencil"
          className="-mx-3 whitespace-nowrap"
          onClick={onEdit}
        >
          Corregir en el formulario
        </ButtonLink>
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
  editHref,
}: {
  needs: SearchNeeds;
  districts: District[];
  editHref?: string;
}) {
  return (
    <Card as="section" aria-label="Lo que buscas" className="space-y-2">
      <div className="-mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-[1.0625rem]">Lo que buscas</h2>
        {editHref && (
          <ButtonLink
            href={editHref}
            kind="quiet"
            size="small"
            compact
            icon="pencil"
            className="-mx-3 whitespace-nowrap"
          >
            Cambiar lo que necesito
          </ButtonLink>
        )}
      </div>
      <SearchedKindLine needs={needs} />
      <NeedGroups needs={needs} districts={districts} />
    </Card>
  );
}
