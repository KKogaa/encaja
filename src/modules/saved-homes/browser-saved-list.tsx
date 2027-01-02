"use client";

import { useEffect, useState } from "react";
import { ErrorNotice } from "@/components/notice";
import type { District } from "@/modules/districts/schema";
import { LoadingSaved } from "./loading-saved";
import { withoutPrice } from "./move";
import { SavedList } from "./saved-list";
import {
  districtNameBySlug,
  type BrowserHome,
  type SavedHomeView,
  type UndoRemoveInput,
} from "./schema";
import {
  browserHomesIn,
  readBrowserHomesText,
  removeFromBrowser,
  saveInBrowser,
} from "./storage";
import { useBrowserHomes } from "./use-browser-homes";

type ReadHomes = (homes: UndoRemoveInput[]) => Promise<SavedHomeView[]>;

function notLoadedView(
  { id, kind, district, savedAt }: BrowserHome,
  districts: District[],
): SavedHomeView {
  return {
    status: "not_loaded",
    id,
    storedIds: [id],
    savedAt,
    kind,
    districtSlug: district,
    districtName: districtNameBySlug(district, districts),
  };
}

async function loadBrowserHomes(
  read: ReadHomes,
  districts: District[],
): Promise<SavedHomeView[] | "unreadable"> {
  const stored = browserHomesIn(readBrowserHomesText());
  if (stored.status === "unreadable") return "unreadable";
  const homes = stored.status === "saved" ? stored.value : [];
  if (homes.length === 0) return [];
  try {
    return await read(homes.map(withoutPrice));
  } catch {
    console.warn("Saved homes could not be loaded");
    return homes.map((home) => notLoadedView(home, districts));
  }
}

export function BrowserOnlyNote({ canSignIn }: { canSignIn: boolean }) {
  const stored = useBrowserHomes();
  if (stored?.status !== "saved" || stored.value.length === 0) return null;
  return (
    <p className="max-w-160">
      Están solo en este navegador: si borras sus datos, se pierden.
      {canSignIn && " Ingresa y pasan a tu cuenta."}
    </p>
  );
}

export function BrowserSavedList({
  read,
  districts,
  canSignIn,
}: {
  read: ReadHomes;
  districts: District[];
  canSignIn: boolean;
}) {
  const [homes, setHomes] = useState<SavedHomeView[] | "unreadable">();

  useEffect(() => {
    let isCurrent = true;
    void loadBrowserHomes(read, districts).then((loaded) => {
      if (isCurrent) setHomes(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [read, districts]);

  if (!homes) return <LoadingSaved />;
  if (homes === "unreadable") {
    return (
      <ErrorNotice>
        No pudimos leer los guardados de este navegador. No los hemos borrado.
        {canSignIn && " Ingresa para guardar avisos en tu cuenta."}
      </ErrorNotice>
    );
  }
  const viewFor = (id: string) => homes.find((view) => view.id === id);

  async function remove({ id }: { id: string }) {
    if (!removeFromBrowser(viewFor(id)?.storedIds ?? [id]))
      throw new Error("Browser storage is blocked");
    return "removed" as const;
  }

  async function undo(input: UndoRemoveInput) {
    const view = viewFor(input.id);
    const price = view?.status === "live" ? view.home.facts.rent : null;
    const result = saveInBrowser({ ...input, price });
    if (result === "blocked") throw new Error("Browser storage is blocked");
    return result;
  }

  return (
    <SavedList
      initialHomes={homes}
      remove={remove}
      undo={undo}
      reload={() => void loadBrowserHomes(read, districts).then(setHomes)}
    />
  );
}
