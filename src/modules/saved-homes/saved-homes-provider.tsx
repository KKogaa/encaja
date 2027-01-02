"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RemoveHomeResult, SaveHomeResult } from "./schema";

export type SaveOutcome =
  "saved" | "full" | "gone" | "failed" | "failed_remove";

type SavedHomesContextValue = {
  savedIds: Set<string>;
  outcomes: Record<string, SaveOutcome | undefined>;
  toggle: (id: string) => void;
};

const SavedHomesContext = createContext<SavedHomesContextValue | undefined>(
  undefined,
);

export function useSavedHomes(): SavedHomesContextValue | undefined {
  return useContext(SavedHomesContext);
}

function setOutcome(
  current: Record<string, SaveOutcome | undefined>,
  id: string,
  outcome: SaveOutcome | undefined,
): Record<string, SaveOutcome | undefined> {
  if (outcome === undefined) {
    const rest = { ...current };
    delete rest[id];
    return rest;
  }
  return { ...current, [id]: outcome };
}

function withId(current: Set<string>, id: string, saved: boolean): Set<string> {
  const next = new Set(current);
  if (saved) next.add(id);
  else next.delete(id);
  return next;
}

export function SavedHomesProvider({
  initialIds,
  save,
  remove,
  children,
}: {
  initialIds: string[];
  save: (input: { id: string }) => Promise<SaveHomeResult>;
  remove: (input: { id: string }) => Promise<RemoveHomeResult>;
  children: ReactNode;
}) {
  const [savedIds, setSavedIds] = useState(() => new Set(initialIds));
  const [outcomes, setOutcomes] = useState<
    Record<string, SaveOutcome | undefined>
  >({});
  const seqRef = useRef<Record<string, number>>({});
  const inFlightRef = useRef<Record<string, Promise<void>>>({});

  function isLatest(id: string, seq: number): boolean {
    return seqRef.current[id] === seq;
  }

  function applySaveResult(id: string, result: SaveHomeResult) {
    if (result === "saved") {
      setOutcomes((prev) => setOutcome(prev, id, "saved"));
      return;
    }
    setSavedIds((prev) => withId(prev, id, false));
    const outcome: SaveOutcome =
      result === "full" ? "full" : result === "gone" ? "gone" : "failed";
    setOutcomes((prev) => setOutcome(prev, id, outcome));
  }

  function enqueue(id: string, run: () => Promise<void>) {
    const previous = inFlightRef.current[id];
    const work = previous ? previous.catch(() => {}).then(run) : run();
    const settled = work.finally(() => {
      if (inFlightRef.current[id] === settled) delete inFlightRef.current[id];
    });
    inFlightRef.current[id] = settled;
  }

  function toggle(id: string) {
    const saving = !savedIds.has(id);
    const seq = (seqRef.current[id] ?? 0) + 1;
    seqRef.current[id] = seq;

    setSavedIds((prev) => withId(prev, id, saving));
    setOutcomes((prev) => setOutcome(prev, id, undefined));

    if (saving) {
      enqueue(id, () =>
        save({ id }).then(
          (result) => {
            if (isLatest(id, seq)) applySaveResult(id, result);
          },
          () => {
            if (!isLatest(id, seq)) return;
            setSavedIds((prev) => withId(prev, id, false));
            setOutcomes((prev) => setOutcome(prev, id, "failed"));
          },
        ),
      );
      return;
    }

    enqueue(id, () =>
      remove({ id }).then(
        () => {},
        () => {
          if (!isLatest(id, seq)) return;
          setSavedIds((prev) => withId(prev, id, true));
          setOutcomes((prev) => setOutcome(prev, id, "failed_remove"));
        },
      ),
    );
  }

  return (
    <SavedHomesContext.Provider value={{ savedIds, outcomes, toggle }}>
      {children}
    </SavedHomesContext.Provider>
  );
}
