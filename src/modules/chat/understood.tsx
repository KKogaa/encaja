import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { WaitNotice } from "@/components/notice";
import { Segmented } from "@/components/segmented";
import type { District } from "@/modules/districts/schema";
import { operationLabels, priorityLabels } from "@/modules/needs/labels";
import {
  rows,
  SearchedKindLine,
  type Row,
} from "@/modules/needs/needs-summary";
import type { DraftNeeds } from "@/modules/needs/reading";
import {
  isPurchase,
  operationSchema,
  prioritySchema,
  type AskedKind,
  type Needs,
  type Operation,
  type Priority,
  type SearchNeeds,
} from "@/modules/needs/schema";
import type { UnderstoodState } from "./contract";

const kindHeadings: Record<AskedKind, string> = {
  whole_home: "Depa entero",
  room: "Habitación",
  either: "Depa o habitación",
};

const flowDiamond =
  "flex items-center gap-2 before:size-2.25 before:shrink-0 before:rotate-45 before:border-[1.5px] before:border-primary";

function shortLabel(label: string): string {
  const text = label.replace(/^Equipamiento: /, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function FlowNeed({ row }: { row: Row }) {
  return (
    <li
      className={
        flowDiamond + (row.priority === "must" ? " before:bg-primary" : "")
      }
    >
      {shortLabel(row.label)}
    </li>
  );
}

function headingFor(needs: DraftNeeds): string {
  if (isPurchase(needs)) return "Depa en venta";
  const { homeKind } = needs as Partial<Needs>;
  return kindHeadings[homeKind ?? "whole_home"];
}

export function SearchCard({
  needs,
  districts,
  editHref,
  onEdit,
  operation,
  onOperationChange,
  disabled = false,
  uncovered = [],
  ignored = [],
}: {
  needs: DraftNeeds;
  districts: District[];
  editHref: string;
  onEdit?: () => void;
  operation: Operation;
  onOperationChange: (operation: Operation) => void;
  disabled?: boolean;
  uncovered?: string[];
  ignored?: string[];
}) {
  const all = rows(needs, districts);
  const must = all.filter((row) => row.priority === "must");
  const nice = all.filter((row) => row.priority === "nice");
  return (
    <div className="space-y-2.5 md:space-y-3">
      <section
        aria-label="Tu búsqueda"
        data-search=""
        className="grid grid-cols-[13.125rem_1fr] items-center gap-x-1 gap-y-2 rounded-card bg-card px-4 py-3 md:grid-cols-[13.125rem_1fr_auto] md:gap-x-5"
      >
        <div className="[&_legend]:sr-only">
          <Segmented
            legend="Operación"
            name="operation"
            options={operationSchema.options.map((option) => ({
              value: option,
              label: operationLabels[option],
            }))}
            value={operation}
            onChange={(next) => onOperationChange(operationSchema.parse(next))}
            disabled={disabled}
          />
        </div>
        <ButtonLink
          href={editHref}
          kind="quiet"
          size="small"
          compact
          icon="pencil"
          className="justify-self-end px-1! md:order-3"
          onClick={onEdit}
        >
          Corregir
        </ButtonLink>
        <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-0.5 md:col-span-1">
          <strong className="font-semibold">{headingFor(needs)}</strong>
          {must.length > 0 && (
            <ul aria-label={priorityLabels.must} className="contents">
              {must.map((row) => (
                <FlowNeed key={row.label} row={row} />
              ))}
            </ul>
          )}
          {nice.length > 0 && (
            <>
              <span className="text-sm text-muted">Deseable:</span>
              <ul aria-label={priorityLabels.nice} className="contents">
                {nice.map((row) => (
                  <FlowNeed key={row.label} row={row} />
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
      {uncovered.length > 0 && (
        <WaitNotice role="status">
          Aún no cubrimos: {uncovered.join(", ")}.
        </WaitNotice>
      )}
      {ignored.length > 0 && (
        <WaitNotice role="status">
          No lo tomamos en cuenta: {ignored.join(", ")}.
        </WaitNotice>
      )}
    </div>
  );
}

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
