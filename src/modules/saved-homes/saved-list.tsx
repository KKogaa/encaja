"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { TileRows } from "@/components/tile";
import {
  detailRows,
  featureRows,
  moneyRow,
  roomFactEntries,
  tenantConditionText,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import { rentalHeading, saleHeading } from "@/modules/listings/home-title";
import {
  labelWithAdverts,
  SourceLinks,
} from "@/modules/listings/listing-facts";
import type { Facts, Money } from "@/modules/listings/schema";
import { features } from "@/modules/needs/labels";
import {
  AdvertFacts,
  Amount,
  HomeCard,
  HomeDetails,
  homeGrid,
  homeLineClass,
  homeTitleClass,
  notCalculatedClass,
  PlaceLine,
  SharedBy,
} from "@/modules/shortlist/home-card";
import { seenDay } from "@/modules/shortlist/match-item";
import { ProjectCard } from "@/modules/shortlist/project-card";
import {
  questionsFor,
  type ProjectHome,
} from "@/modules/shortlist/project-matches";
import {
  computePricePerM2,
  isSaleUnconfirmed,
  saleTotalPrice,
} from "@/modules/shortlist/rank-sales";
import { SaleMatchItem } from "@/modules/shortlist/sale-match-item";
import type { SaleHome, SaleMatch } from "@/modules/shortlist/sale-schema";
import { rentalMapPlace } from "@/modules/shortlist/map-place";
import { PhotoGrid } from "@/modules/shortlist/photo-gallery";
import { galleryOf } from "@/modules/shortlist/photo-viewer";
import type { SharedHome } from "@/modules/shortlist/schema";
import { savedHomesConfig } from "./config";
import { PriceChange } from "./price-change";
import { removeFromBrowser } from "./storage";
import type {
  RemoveHomeResult,
  SavedHomeKind,
  SavedHomeView,
  UndoRemoveInput,
  UndoRemoveResult,
} from "./schema";

type ItemState =
  | { state: "shown"; view: SavedHomeView; error?: "remove" }
  | {
      state: "removed";
      view: SavedHomeView;
      title: string;
      error?: "undo" | "full";
    };

const goneKinds: Record<SavedHomeKind, string> = {
  home: "Depa entero",
  room: "Habitación",
  sale: "Aviso en venta",
  project: "Proyecto",
};

function goneTitle(
  view: Extract<SavedHomeView, { status: "gone" | "not_loaded" }>,
): string {
  const kindLabel = goneKinds[view.kind];
  return view.districtName
    ? `${kindLabel} en ${view.districtName}`
    : `${kindLabel}, distrito no indicado`;
}

function titleOf(view: SavedHomeView): string {
  if (view.status !== "live") return goneTitle(view);
  if (view.kind === "sale") return saleHeading(view.home.facts).title;
  if (view.kind === "project") {
    const { district } = view.home.facts;
    return district
      ? `Proyecto en ${district}`
      : "Proyecto, distrito no indicado";
  }
  return rentalHeading(view.home.facts, view.home.address).title;
}

function detailsLabel(photos: number): string {
  if (photos === 0) return "Ver detalles";
  return photos === 1
    ? "Ver detalles y foto"
    : `Ver detalles y ${photos} fotos`;
}

function priceSummary(facts: Facts): {
  label: string;
  money: Money | null;
  incomplete: boolean;
  extra: FactRow[];
} {
  const { rent, maintenance } = facts;
  if (!rent) {
    return {
      label: "Alquiler al mes",
      money: null,
      incomplete: false,
      extra: [],
    };
  }
  if (maintenance === "included") {
    return {
      label: "Costo al mes",
      money: rent,
      incomplete: false,
      extra: [],
    };
  }
  if (
    maintenance &&
    maintenance.currency &&
    rent.currency &&
    maintenance.currency === rent.currency
  ) {
    return {
      label: "Costo al mes",
      money: {
        amount: rent.amount + maintenance.amount,
        currency: rent.currency,
      },
      incomplete: false,
      extra: [],
    };
  }
  return {
    label: "Costo al mes",
    money: rent,
    incomplete: true,
    extra: maintenance ? [moneyRow("Mantenimiento", maintenance)] : [],
  };
}

function savedFactRows(facts: Facts): { asked: FactRow[]; others: FactRow[] } {
  const asked = [moneyRow("Alquiler", facts.rent), ...detailRows(facts)];
  if (isRoom(facts.homeKind)) {
    const roomRows: FactRow[] = roomFactEntries(facts)
      .filter((entry) => entry.value !== null)
      .map(({ label, value }) => ({ label, value: value!, missing: false }));
    const extraFeatures = (["balcony", "parking"] as const).filter(
      (feature) => facts[feature] !== null,
    );
    return {
      asked,
      others: [...roomRows, ...featureRows(facts, extraFeatures)],
    };
  }
  return { asked, others: featureRows(facts, features) };
}

function RemoveButton({
  title,
  onRemove,
}: {
  title: string;
  onRemove: () => void;
}) {
  return (
    <Button
      type="button"
      kind="quiet"
      size="small"
      compact
      icon="close"
      aria-label={`Quitar ${title}`}
      onClick={onRemove}
    >
      Quitar
    </Button>
  );
}

function removeError(error?: "remove") {
  return (
    error === "remove" && (
      <ErrorNotice>
        <p className="text-sm">No se pudo quitar. Intenta de nuevo.</p>
      </ErrorNotice>
    )
  );
}

function savedSaleMatch(listing: SaleHome): SaleMatch {
  const { facts } = listing;
  const currency = facts.salePrice?.currency ?? "PEN";
  const totalPrice = saleTotalPrice(facts, currency, null);
  return {
    listing,
    totalPrice,
    pricePerM2: computePricePerM2(totalPrice, facts),
    unconfirmed: isSaleUnconfirmed(listing.lastSeenAt, new Date()),
    checks: [],
    explanation: {
      unknowns: [],
      tradeoffs: [],
      reasons: [],
      pricePerM2: computePricePerM2(totalPrice, facts),
      pricePerM2Text: "",
      maintenanceText: null,
    },
  };
}

function savedProjectMatch(project: ProjectHome) {
  return {
    project,
    priceFrom: null,
    unconfirmed: isSaleUnconfirmed(project.lastSeenAt, new Date()),
    fit: "",
    known: [],
    questions: questionsFor(undefined, project.facts),
  };
}

function LiveSavedCard({
  home,
  note,
  onRemove,
  error,
}: {
  home: SharedHome;
  note: ReactNode;
  onRemove: () => void;
  error?: "remove";
}) {
  const heading = rentalHeading(home.facts, home.address);
  const price = priceSummary(home.facts);
  const { asked, others } = savedFactRows(home.facts);
  const condition = isRoom(home.facts.homeKind)
    ? tenantConditionText(home.facts.tenantPreference)
    : undefined;
  const gallery =
    home.photos &&
    galleryOf(home.photos, {
      id: home.id,
      district: heading.title,
      home: heading.title,
      ...home.source,
    });
  return (
    <HomeCard
      id={home.id}
      gallery={gallery}
      heading={
        <>
          <h2 tabIndex={-1} className={homeTitleClass}>
            {heading.title}
          </h2>
          {heading.line && <p className={homeLineClass}>{heading.line}</p>}
          <PlaceLine
            address={home.address}
            map={rentalMapPlace(home)}
            fromStreet={heading.from === "street"}
          />
          <SharedBy name={home.sharedBy} />
        </>
      }
      price={
        <dl className="shrink-0 text-sm">
          <div>
            <dt className="text-muted">{price.label}</dt>
            {price.money ? (
              <dd>
                <Amount money={price.money} />
                {price.incomplete && (
                  <small className="block text-sm">(incompleto)</small>
                )}
              </dd>
            ) : (
              <dd className={notCalculatedClass}>sin calcular</dd>
            )}
          </div>
          {price.extra.map(({ label, value, missing }) => (
            <div key={label} className="flex flex-wrap gap-x-1">
              <dt className="text-muted">{label}</dt>
              <dd className={missing ? "text-muted italic" : "font-semibold"}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      }
    >
      {note}
      <HomeDetails
        label={labelWithAdverts(
          detailsLabel(gallery?.addresses.length ?? 0),
          home.source.adverts,
        )}
        action={<RemoveButton title={heading.title} onRemove={onRemove} />}
        after={removeError(error)}
      >
        {gallery && <PhotoGrid gallery={gallery} />}
        <div className="flex flex-col gap-4 border-t border-line pt-3.5">
          <AdvertFacts asked={asked} others={others} />
          {condition && (
            <p>
              El aviso pide: <strong>{condition}</strong>.
            </p>
          )}
          <SourceLinks source={home.source} />
        </div>
      </HomeDetails>
    </HomeCard>
  );
}

function UnavailableSavedCard({
  view,
  onRemove,
  error,
}: {
  view: Extract<SavedHomeView, { status: "gone" | "not_loaded" }>;
  onRemove: () => void;
  error?: "remove";
}) {
  const title = goneTitle(view);
  const isGone = view.status === "gone";
  return (
    <li className="min-w-0">
      <div className="flex h-full flex-col overflow-hidden rounded-card border-2 border-card bg-card">
        <div className="relative h-28 shrink-0 overflow-hidden md:h-35">
          <TileRows id={view.id} className="size-full" />
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <p
            className={`w-fit rounded px-2 py-0.5 text-sm font-bold ${
              isGone ? "bg-tint-strong text-foreground" : "bg-wait text-on-wait"
            }`}
          >
            {isGone ? "Ya no está publicado en encaja" : "No se pudo cargar"}
          </p>
          <h2 tabIndex={-1} className={homeTitleClass}>
            {title}
          </h2>
          <p className="text-sm text-muted">
            Lo guardaste el {seenDay(new Date(view.savedAt))}
          </p>
          <div className="mt-auto flex flex-col gap-2 pt-2">
            <div className="flex justify-end">
              <Button
                type="button"
                kind="quiet"
                size="small"
                compact
                icon="close"
                aria-label={`Quitar ${title}`}
                className="-mr-3"
                onClick={onRemove}
              >
                Quitar
              </Button>
            </div>
            {error === "remove" && (
              <ErrorNotice>
                <p className="text-sm">No se pudo quitar. Intenta de nuevo.</p>
              </ErrorNotice>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function notLoadedMessage(count: number): string {
  return count === 1
    ? "No pudimos cargar 1 de tus guardados. No se han borrado."
    : `No pudimos cargar ${count} de tus guardados. No se han borrado.`;
}

function reconcileItems(
  previous: ItemState[],
  initialHomes: SavedHomeView[],
): ItemState[] {
  const freshById = new Map(initialHomes.map((view) => [view.id, view]));
  const updated = previous.flatMap((item): ItemState[] => {
    if (item.state === "removed") {
      freshById.delete(item.view.id);
      return [item];
    }
    const fresh = freshById.get(item.view.id);
    if (!fresh) return [];
    freshById.delete(item.view.id);
    return [{ state: "shown", view: fresh }];
  });
  const added: ItemState[] = [...freshById.values()].map((view) => ({
    state: "shown",
    view,
  }));
  return [...added, ...updated].toSorted((a, b) =>
    b.view.savedAt.localeCompare(a.view.savedAt),
  );
}

function LiveSavedItem({
  view,
  error,
  onRemove,
}: {
  view: Extract<SavedHomeView, { status: "live" }>;
  error?: "remove";
  onRemove: () => void;
}) {
  const note = <PriceChange view={view} />;
  const foot = {
    note,
    action: <RemoveButton title={titleOf(view)} onRemove={onRemove} />,
    after: removeError(error),
  };
  if (view.kind === "sale")
    return <SaleMatchItem match={savedSaleMatch(view.home)} foot={foot} />;
  if (view.kind === "project")
    return <ProjectCard match={savedProjectMatch(view.home)} foot={foot} />;
  return (
    <LiveSavedCard
      home={view.home}
      note={note}
      error={error}
      onRemove={onRemove}
    />
  );
}

export function SavedList({
  initialHomes,
  remove,
  undo,
  reload,
}: {
  initialHomes: SavedHomeView[];
  remove: (input: { id: string }) => Promise<RemoveHomeResult>;
  undo: (input: UndoRemoveInput) => Promise<UndoRemoveResult>;
  reload?: () => void;
}) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initialHomes);
  const [items, setItems] = useState<ItemState[]>(() =>
    initialHomes.map((view) => ({ state: "shown", view })),
  );
  if (initialHomes !== prevInitial) {
    setPrevInitial(initialHomes);
    setItems((current) => reconcileItems(current, initialHomes));
  }
  const focusTargetRef = useRef<{ id: string; kind: "undo" | "title" }>(
    undefined,
  );
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const focusTarget = focusTargetRef.current;
    if (!focusTarget) return;
    focusTargetRef.current = undefined;
    const index = items.findIndex((item) => item.view.id === focusTarget.id);
    const node = listRef.current?.children[index] as HTMLElement | undefined;
    const target =
      focusTarget.kind === "undo"
        ? node?.querySelector<HTMLElement>("button")
        : node?.querySelector<HTMLElement>("h2");
    target?.focus();
  }, [items]);

  const notLoadedCount = items.filter(
    (item) => item.state === "shown" && item.view.status === "not_loaded",
  ).length;

  function patchItem(id: string, update: (item: ItemState) => ItemState) {
    setItems((current) =>
      current.map((item) => (item.view.id === id ? update(item) : item)),
    );
  }

  async function handleRemove(view: SavedHomeView) {
    const title = titleOf(view);
    focusTargetRef.current = { id: view.id, kind: "undo" };
    patchItem(view.id, () => ({ state: "removed", view, title }));
    try {
      await remove({ id: view.id });
      removeFromBrowser([view.id, ...view.storedIds]);
    } catch {
      patchItem(view.id, () => ({ state: "shown", view, error: "remove" }));
    }
  }

  async function handleUndo(view: SavedHomeView, title: string) {
    focusTargetRef.current = { id: view.id, kind: "title" };
    const restored =
      view.status === "live" ? { ...view, priceWhenSaved: undefined } : view;
    patchItem(view.id, () => ({ state: "shown", view: restored }));
    try {
      const result = await undo({
        id: view.id,
        kind: view.kind,
        district: view.districtSlug,
        savedAt: view.savedAt,
      });
      if (result === "full") {
        patchItem(view.id, () => ({
          state: "removed",
          view,
          title,
          error: "full",
        }));
      }
    } catch {
      patchItem(view.id, () => ({
        state: "removed",
        view,
        title,
        error: "undo",
      }));
    }
  }

  if (items.length === 0) {
    return (
      <Card className="space-y-4">
        <p>
          Aún no tienes guardados. Toca Guardar en los avisos que te gusten.
        </p>
        <ButtonLink href="/opciones">Ver mis opciones</ButtonLink>
      </Card>
    );
  }

  return (
    <div className="flex w-full flex-col gap-3 md:gap-4">
      {notLoadedCount > 0 && (
        <ErrorNotice>
          <p>{notLoadedMessage(notLoadedCount)}</p>
          <Button
            type="button"
            kind="quiet"
            size="small"
            compact
            icon="restart"
            className="mt-1"
            onClick={reload ?? (() => router.refresh())}
          >
            Reintentar
          </Button>
        </ErrorNotice>
      )}
      <ol ref={listRef} className={homeGrid}>
        {items.map((item) => {
          if (item.state === "removed") {
            return (
              <li key={item.view.id} className="min-w-0 md:col-span-2">
                <Card className="flex flex-col gap-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>Quitaste {item.title}.</p>
                    <Button
                      type="button"
                      kind="quiet"
                      size="small"
                      compact
                      className="-mr-3"
                      onClick={() => handleUndo(item.view, item.title)}
                    >
                      Deshacer
                    </Button>
                  </div>
                  {item.error === "full" && (
                    <WaitNotice role="status" className="text-sm">
                      Ya tienes {savedHomesConfig.maxSaved} guardados, el
                      máximo.
                    </WaitNotice>
                  )}
                  {item.error === "undo" && (
                    <ErrorNotice>
                      <p className="text-sm">
                        No se pudo deshacer. Intenta de nuevo.
                      </p>
                    </ErrorNotice>
                  )}
                </Card>
              </li>
            );
          }
          if (item.view.status === "live") {
            const { view } = item;
            return (
              <LiveSavedItem
                key={view.id}
                view={view}
                error={item.error}
                onRemove={() => handleRemove(view)}
              />
            );
          }
          return (
            <UnavailableSavedCard
              key={item.view.id}
              view={item.view}
              error={item.error}
              onRemove={() => handleRemove(item.view)}
            />
          );
        })}
      </ol>
    </div>
  );
}
