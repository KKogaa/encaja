"use client";

import { EventType } from "@ag-ui/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { District } from "@/modules/districts/schema";
import {
  numberedListings,
  parseStoredListings,
  readStoredListings,
} from "@/modules/listings/storage";
import {
  forgetDescribed,
  storeDescribed,
} from "@/modules/needs/described-storage";
import type { Needs } from "@/modules/needs/schema";
import {
  parseStoredNeeds,
  readStoredText,
  storeNeeds,
} from "@/modules/needs/storage";
import {
  changedNeeds,
  compareShortlists,
  type ShortlistComparison,
} from "@/modules/shortlist/compare-shortlists";
import { rankListings } from "@/modules/shortlist/rank-listings";
import type { Match, ShortlistResult } from "@/modules/shortlist/schema";
import { chatTimers } from "./client-config";
import {
  chatContract,
  chatPath,
  chatStateSchema,
  type ChatIntent,
  type ChatResult,
  type UnderstoodState,
} from "./contract";
import { readEvents } from "./events";
import { forgetKeptMessage, keepMessage } from "./kept-message";

export type SelectionState = {
  needs: Needs;
  shortlist: ShortlistResult | undefined;
  extractoUnavailable: boolean;
  saveFailed: boolean;
  ownUnreadable: boolean;
};

export type RunPhase =
  | { status: "idle" }
  | { status: "working"; stage: "read" | "search"; slow: boolean }
  | { status: "question"; interruptId: string; question: string }
  | { status: "incomplete"; missing: ("budget" | "districts")[] }
  | { status: "unchanged"; notes: string[] }
  | {
      status: "selection";
      selection: SelectionState;
      comparison?: ShortlistComparison;
      notes: string[];
    }
  | { status: "failed"; stage: "read" | "search" }
  | { status: "limited" }
  | { status: "reload" };

export type TurnSummary = {
  id: string;
  text: string;
  asked?: { question: string; answer: string };
  line: string;
};

type UndoPoint = {
  needs: Needs;
  selection: SelectionState | undefined;
  history: TurnSummary[];
  turn: ActiveTurn | undefined;
};

export type ActiveTurn = {
  id: string;
  intent: ChatIntent;
  text: string;
  asked?: { question: string; answer: string };
  understood?: UnderstoodState;
  notes: string[];
  undoPoint?: UndoPoint;
  phase: RunPhase;
};

type ResumeInput = {
  interruptId: string;
  question: string;
  answer: string;
};

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
    return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function matchesOf(shortlist: ShortlistResult | undefined): Match[] {
  return shortlist?.result.status === "ranked" ? shortlist.result.matches : [];
}

export function selectionLine(selection: SelectionState): string | undefined {
  const result = selection.shortlist?.result;
  if (!result) return undefined;
  if (result.status === "no_listings") return "Aún no tienes avisos.";
  if (result.status === "nothing_fits") return "Ningún aviso encaja.";
  return result.matches.length === 1
    ? "Solo este aviso encaja."
    : `Estos ${result.matches.length} avisos encajan mejor.`;
}

function turnSummaryLine(turn: ActiveTurn): string {
  switch (turn.phase.status) {
    case "selection":
      return selectionLine(turn.phase.selection) ?? "";
    case "unchanged":
      return "No cambiamos nada.";
    case "incomplete":
      return "Faltan datos para buscar.";
    case "failed":
      return "No se pudo.";
    case "limited":
      return "Demasiados pedidos seguidos.";
    case "reload":
      return "Recarga la página.";
    case "question":
      return turn.phase.question;
    case "working":
      return turn.phase.stage === "search"
        ? "Buscando avisos…"
        : "Leyendo lo que escribiste…";
    case "idle":
      return "";
  }
}

function rankSelection(
  result: Extract<ChatResult, { status: "selection" }>,
  districts: District[],
): SelectionState {
  const saved = storeNeeds(result.needs);
  if (saved) forgetDescribed();
  const stored = numberedListings(parseStoredListings(readStoredListings()));
  if (stored.status === "unreadable") {
    return {
      needs: result.needs,
      shortlist: undefined,
      ownUnreadable: true,
      saveFailed: !saved,
      extractoUnavailable: result.extractoUnavailable,
    };
  }
  const own = stored.status === "saved" ? stored.value : [];
  const shortlist = rankListings(
    {
      needs: result.needs,
      listings: [...own, ...result.homes],
      districts,
      rate: result.rate,
    },
    result.leftOut,
  );
  return {
    needs: result.needs,
    shortlist,
    ownUnreadable: false,
    saveFailed: !saved,
    extractoUnavailable: result.extractoUnavailable,
  };
}

function comparisonFor(
  undoPoint: UndoPoint | undefined,
  nextSelection: SelectionState,
  result: Extract<ChatResult, { status: "selection" }>,
  districts: District[],
): ShortlistComparison | undefined {
  if (!undoPoint) return undefined;
  if (!undoPoint.selection) {
    return {
      changed: changedNeeds(undoPoint.needs, result.needs, districts),
      previous: undefined,
      dropped: [],
      sameOrder: false,
    };
  }
  return compareShortlists({
    before: undoPoint.needs,
    after: result.needs,
    previousMatches: matchesOf(undoPoint.selection.shortlist),
    matches: matchesOf(nextSelection.shortlist),
    districts,
    rate: result.rate,
    hasShortlist: nextSelection.shortlist !== undefined,
  });
}

function currentStoredNeeds(fallback: Needs | undefined): Needs | undefined {
  const stored = parseStoredNeeds(readStoredText());
  return stored.status === "saved" ? stored.needs : fallback;
}

export function useChat({
  initialText = "",
  initialAdjustment = "",
  savedNeeds: initialSavedNeeds,
  districts,
  onIncomplete,
}: {
  initialText?: string;
  initialAdjustment?: string;
  savedNeeds?: Needs;
  districts: District[];
  onIncomplete: (hasSavedNeeds: boolean) => void;
}) {
  const [text, setText] = useState(initialText);
  const [adjustment, setAdjustment] = useState(initialAdjustment);
  const [savedNeeds, setSavedNeeds] = useState<Needs | undefined>(
    initialSavedNeeds,
  );
  const [startingOver, setStartingOver] = useState(false);
  const [talking, setTalking] = useState(false);
  const [history, setHistory] = useState<TurnSummary[]>([]);
  const [current, setCurrent] = useState<ActiveTurn | undefined>(undefined);
  const [lastSelection, setLastSelection] = useState<
    SelectionState | undefined
  >(undefined);

  const threadIdRef = useRef<string | undefined>(undefined);
  const lastRunRef = useRef<
    | {
        intent: ChatIntent;
        message: string;
        resume?: ResumeInput;
        undoPoint?: UndoPoint;
      }
    | undefined
  >(undefined);
  const activeRunRef = useRef<AbortController | undefined>(undefined);
  const currentRef = useRef<ActiveTurn | undefined>(undefined);
  const historyRef = useRef<TurnSummary[]>([]);
  const lastSelectionRef = useRef<SelectionState | undefined>(undefined);
  const savedNeedsRef = useRef<Needs | undefined>(initialSavedNeeds);
  const districtsRef = useRef(districts);
  const onIncompleteRef = useRef(onIncomplete);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    lastSelectionRef.current = lastSelection;
  }, [lastSelection]);

  useEffect(() => {
    savedNeedsRef.current = savedNeeds;
  }, [savedNeeds]);

  useEffect(() => {
    districtsRef.current = districts;
  }, [districts]);

  useEffect(() => {
    onIncompleteRef.current = onIncomplete;
  }, [onIncomplete]);

  useEffect(() => {
    return () => {
      activeRunRef.current?.abort();
    };
  }, []);

  const updateCurrent = useCallback(
    (updater: (turn: ActiveTurn) => ActiveTurn) => {
      setCurrent((turn) => (turn ? updater(turn) : turn));
    },
    [],
  );

  const run = useCallback(
    async ({
      intent,
      message,
      resume,
      archivePrevious,
      undoPoint,
    }: {
      intent: ChatIntent;
      message: string;
      resume?: ResumeInput;
      archivePrevious: boolean;
      undoPoint?: UndoPoint;
    }) => {
      activeRunRef.current?.abort();
      const controller = new AbortController();
      activeRunRef.current = controller;

      if (!threadIdRef.current) threadIdRef.current = createId();
      const threadId = threadIdRef.current;
      const runId = createId();

      const stateNeeds =
        intent === "change"
          ? currentStoredNeeds(
              undoPoint?.needs ??
                lastSelectionRef.current?.needs ??
                savedNeedsRef.current,
            )
          : undefined;
      const effectiveUndoPoint: UndoPoint | undefined =
        intent === "change" && stateNeeds
          ? {
              needs: stateNeeds,
              selection: undoPoint?.selection,
              history: undoPoint?.history ?? historyRef.current,
              turn: undoPoint?.turn,
            }
          : undefined;

      if (intent === "change") {
        keepMessage(message);
      } else {
        storeDescribed({ text: message });
      }

      if (archivePrevious && currentRef.current) {
        const previous = currentRef.current;
        const line = turnSummaryLine(previous);
        if (line) {
          const nextHistory = [
            ...historyRef.current,
            {
              id: previous.id,
              text: previous.text,
              asked: previous.asked,
              line,
            },
          ];
          historyRef.current = nextHistory;
          setHistory(nextHistory);
        }
      }

      const turnId = archivePrevious
        ? createId()
        : (currentRef.current?.id ?? createId());
      const asked = resume
        ? { question: resume.question, answer: resume.answer }
        : currentRef.current?.asked && !archivePrevious
          ? currentRef.current.asked
          : undefined;

      const nextTurn: ActiveTurn = {
        id: turnId,
        intent,
        text: message,
        asked,
        understood: undefined,
        notes: [],
        undoPoint: effectiveUndoPoint,
        phase: { status: "working", stage: "read", slow: false },
      };
      currentRef.current = nextTurn;
      setCurrent(nextTurn);
      setTalking(true);
      lastRunRef.current = {
        intent,
        message,
        resume,
        undoPoint: effectiveUndoPoint,
      };

      let stage: "read" | "search" = "read";
      let sawResult = false;
      let finished = false;
      let latestUnderstood: UnderstoodState | undefined;
      let latestNotes: string[] = [];

      const slowTimer = setTimeout(() => {
        if (activeRunRef.current !== controller || sawResult) return;
        updateCurrent((turn) =>
          turn.phase.status === "working"
            ? { ...turn, phase: { ...turn.phase, slow: true } }
            : turn,
        );
      }, chatTimers.slowAfterMs);

      const abortTimer = setTimeout(() => {
        if (activeRunRef.current === controller) controller.abort();
      }, chatTimers.runWaitMs);

      const clearTimers = () => {
        clearTimeout(slowTimer);
        clearTimeout(abortTimer);
      };

      try {
        const response = await fetch(chatPath, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({
            threadId,
            runId,
            messages: [{ role: "user", content: message }],
            ...(resume && {
              resume: [
                {
                  interruptId: resume.interruptId,
                  status: "resolved",
                  payload: {
                    question: resume.question,
                    answer: resume.answer,
                  },
                },
              ],
            }),
            ...(intent === "change" &&
              stateNeeds && { state: { needs: stateNeeds } }),
            forwardedProps: { contract: chatContract, intent },
          }),
          signal: controller.signal,
        });

        if (activeRunRef.current !== controller) return;

        if (response.status === 429) {
          updateCurrent((turn) => ({ ...turn, phase: { status: "limited" } }));
          return;
        }
        if (response.status === 409) {
          if (intent === "change") {
            keepMessage(message);
          } else {
            storeDescribed({ text: message });
          }
          updateCurrent((turn) => ({ ...turn, phase: { status: "reload" } }));
          return;
        }
        if (!response.ok || !response.body) {
          updateCurrent((turn) => ({
            ...turn,
            phase: { status: "failed", stage },
          }));
          return;
        }

        for await (const event of readEvents(response.body)) {
          if (activeRunRef.current !== controller) return;

          if (event.type === EventType.STEP_STARTED) {
            stage = event.stepName === "search" ? "search" : "read";
            updateCurrent((turn) =>
              turn.phase.status === "working"
                ? { ...turn, phase: { ...turn.phase, stage } }
                : turn,
            );
            continue;
          }

          if (event.type === EventType.STATE_SNAPSHOT) {
            const parsed = chatStateSchema.safeParse(event.snapshot);
            if (!parsed.success) {
              updateCurrent((turn) => ({
                ...turn,
                phase: { status: "failed", stage },
              }));
              return;
            }
            if (parsed.data.understood) {
              latestUnderstood = parsed.data.understood;
            }
            if (parsed.data.notes) {
              latestNotes = parsed.data.notes;
            }
            updateCurrent((turn) => ({
              ...turn,
              ...(latestUnderstood && { understood: latestUnderstood }),
              notes: latestNotes,
            }));

            const result = parsed.data.result;
            if (!result) continue;
            sawResult = true;
            clearTimeout(slowTimer);

            if (result.status === "incomplete") {
              storeDescribed({
                text: message,
                ...(latestUnderstood && {
                  reading: { status: "read", ...latestUnderstood },
                }),
              });
              updateCurrent((turn) => ({
                ...turn,
                phase: { status: "incomplete", missing: result.missing },
              }));
              onIncompleteRef.current(savedNeedsRef.current !== undefined);
              continue;
            }

            if (result.status === "unchanged") {
              forgetKeptMessage();
              setAdjustment("");
              updateCurrent((turn) => ({
                ...turn,
                notes: latestNotes,
                phase: { status: "unchanged", notes: latestNotes },
              }));
              continue;
            }

            const ranked = rankSelection(result, districtsRef.current);
            if (intent === "change") {
              forgetKeptMessage();
              setAdjustment("");
            }
            setSavedNeeds(result.needs);
            savedNeedsRef.current = result.needs;
            setStartingOver(false);
            lastSelectionRef.current = ranked;
            setLastSelection(ranked);
            const comparison = comparisonFor(
              effectiveUndoPoint,
              ranked,
              result,
              districtsRef.current,
            );
            updateCurrent((turn) => ({
              ...turn,
              understood: latestUnderstood,
              notes: latestNotes,
              phase: {
                status: "selection",
                selection: ranked,
                comparison,
                notes: latestNotes,
              },
            }));
            continue;
          }

          if (event.type === EventType.RUN_ERROR) {
            finished = true;
            updateCurrent((turn) => ({
              ...turn,
              phase: {
                status: "failed",
                stage: event.code === "search_failed" ? "search" : "read",
              },
            }));
            return;
          }

          if (event.type === EventType.RUN_FINISHED) {
            finished = true;
            const interrupt =
              event.outcome?.type === "interrupt"
                ? event.outcome.interrupts[0]
                : undefined;
            const interruptMessage = interrupt?.message;
            if (interrupt && interruptMessage) {
              updateCurrent((turn) => ({
                ...turn,
                phase: {
                  status: "question",
                  interruptId: interrupt.id,
                  question: interruptMessage,
                },
              }));
              return;
            }
            if (!sawResult) {
              updateCurrent((turn) => ({
                ...turn,
                phase: { status: "failed", stage },
              }));
            }
            return;
          }
        }

        if (!finished) {
          updateCurrent((turn) => ({
            ...turn,
            phase: { status: "failed", stage },
          }));
        }
      } catch {
        if (activeRunRef.current !== controller) return;
        updateCurrent((turn) => ({
          ...turn,
          phase: { status: "failed", stage },
        }));
      } finally {
        clearTimers();
      }
    },
    [updateCurrent],
  );

  const send = useCallback(
    (nextText?: string) => {
      const chosen = (nextText ?? text).trim();
      if (!chosen) return;
      setText(chosen);
      void run({
        intent: "describe",
        message: chosen,
        archivePrevious: false,
      });
    },
    [run, text],
  );

  const adjust = useCallback(
    (nextText?: string) => {
      const chosen = (nextText ?? adjustment).trim();
      if (!chosen) return;
      setAdjustment(chosen);
      const fallbackNeeds =
        lastSelectionRef.current?.needs ?? savedNeedsRef.current;
      const baseNeeds = currentStoredNeeds(fallbackNeeds);
      if (!baseNeeds) return;
      void run({
        intent: "change",
        message: chosen,
        archivePrevious: talking && currentRef.current !== undefined,
        undoPoint: {
          needs: baseNeeds,
          selection: lastSelectionRef.current,
          history: historyRef.current,
          turn: currentRef.current,
        },
      });
    },
    [adjustment, run, talking],
  );

  const answer = useCallback(
    (reply: string) => {
      const clean = reply.trim();
      const active = currentRef.current;
      if (!active || active.phase.status !== "question" || !clean) return;
      void run({
        intent: active.intent,
        message: active.text,
        archivePrevious: false,
        undoPoint: active.undoPoint,
        resume: {
          interruptId: active.phase.interruptId,
          question: active.phase.question,
          answer: clean,
        },
      });
    },
    [run],
  );

  const retry = useCallback(() => {
    const last = lastRunRef.current;
    if (!last) return;
    void run({
      intent: last.intent,
      message: last.message,
      resume: last.resume,
      archivePrevious: false,
      undoPoint: last.undoPoint,
    });
  }, [run]);

  const undo = useCallback(async () => {
    const point = currentRef.current?.undoPoint;
    if (!point) return;
    if (!storeNeeds(point.needs)) {
      throw new Error("The browser does not allow saving");
    }
    setSavedNeeds(point.needs);
    savedNeedsRef.current = point.needs;
    if (!point.selection) {
      lastSelectionRef.current = undefined;
      setLastSelection(undefined);
      historyRef.current = [];
      setHistory([]);
      setCurrent(undefined);
      currentRef.current = undefined;
      setTalking(false);
      return;
    }
    lastSelectionRef.current = point.selection;
    setLastSelection(point.selection);
    historyRef.current = point.history;
    setHistory(point.history);
    const restored: ActiveTurn = point.turn ?? {
      id: currentRef.current?.id ?? createId(),
      intent: "describe",
      text: currentRef.current?.text ?? "",
      understood: {
        draft: point.needs,
        uncovered: [],
        ignored: [],
      },
      notes: [],
      phase: {
        status: "selection",
        selection: point.selection,
        notes: [],
      },
    };
    currentRef.current = restored;
    setCurrent(restored);
  }, []);

  const startOver = useCallback(() => {
    activeRunRef.current?.abort();
    setStartingOver(true);
    setTalking(false);
    setHistory([]);
    setCurrent(undefined);
    currentRef.current = undefined;
    setLastSelection(undefined);
    lastSelectionRef.current = undefined;
    setText("");
  }, []);

  const keepForForm = useCallback(() => {
    const active = currentRef.current;
    const clean = (active?.intent === "describe" ? active.text : text).trim();
    if (!clean) return;
    storeDescribed({
      text: clean,
      ...(active?.understood && {
        reading: { status: "read", ...active.understood },
      }),
    });
  }, [text]);

  return {
    talking,
    savedNeeds: startingOver ? undefined : savedNeeds,
    hasSavedNeeds: savedNeeds !== undefined,
    text,
    setText,
    adjustment,
    setAdjustment,
    history,
    current,
    lastSelection,
    send,
    adjust,
    answer,
    retry,
    undo,
    startOver,
    keepForForm,
  };
}
