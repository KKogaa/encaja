"use client";

import { EventType } from "@ag-ui/core";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { creditCount } from "@/modules/credits/labels";
import { resultPrice, type Refusal } from "@/modules/credits/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import {
  isPurchase,
  operationOf,
  type Needs,
  type Operation,
  type PurchaseNeeds,
  type SearchNeeds,
} from "@/modules/needs/schema";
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
import { matchConfig } from "@/modules/shortlist/match-config";
import { rankListings } from "@/modules/shortlist/rank-listings";
import { fewMatchesText, noMatchText } from "@/modules/shortlist/result-text";
import type { SaleShortlistResult } from "@/modules/shortlist/sale-schema";
import {
  maxListed,
  maxMatches,
  type Match,
  type ShortlistResult,
} from "@/modules/shortlist/schema";
import { chatTimers } from "./client-config";
import {
  chatContract,
  chatPath,
  chatStateSchema,
  type ChatCredits,
  type ChatIntent,
  type ChatResult,
  type UnderstoodState,
} from "./contract";
import { showsPrice } from "./cost";
import { readEvents } from "./events";
import { forgetKeptMessage, keepMessage } from "./kept-message";

export type SaleSelection = {
  needs: PurchaseNeeds;
  sales: SaleShortlistResult;
  saveFailed: boolean;
  charged?: boolean;
};

export type RentalSelection = {
  needs: Needs;
  shortlist: ShortlistResult | undefined;
  extractoUnavailable: boolean;
  saveFailed: boolean;
  ownUnreadable: boolean;
  charged?: boolean;
  noMatch?: string;
};

export type SelectionState = RentalSelection | SaleSelection;

export function isSaleSelection(
  selection: SelectionState,
): selection is SaleSelection {
  return "sales" in selection;
}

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
  | {
      status: "refused";
      reason: Refusal;
      comparison?: ShortlistComparison;
      notes: string[];
    }
  | { status: "homes_unavailable" }
  | { status: "failed"; stage: "read" | "search" }
  | { status: "limited" }
  | { status: "signed_out" }
  | { status: "reload" };

export type TurnSummary = {
  id: string;
  intent: ChatIntent;
  text: string;
  asked?: { question: string; answer: string };
  line: string;
};

type UndoPoint = {
  needs: SearchNeeds;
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

type RunInput = {
  intent: ChatIntent;
  message: string;
  resume?: ResumeInput;
  undoPoint?: UndoPoint;
  pay?: boolean;
};

type SentRun = RunInput & {
  reopens: boolean;
  pay: boolean;
  needsShown: SearchNeeds | undefined;
  operation: Operation | undefined;
};

export const someFit = "Hay avisos que encajan.";
export const sessionEnded = "Tu sesión terminó.";
export const nothingChanged = "No cambiamos nada.";

const stoppedStatuses: ReadonlySet<RunPhase["status"]> = new Set([
  "failed",
  "homes_unavailable",
  "limited",
  "signed_out",
  "reload",
]);

export function isStopped(phase: RunPhase): boolean {
  return stoppedStatuses.has(phase.status);
}

export function workingLine(stage: "read" | "search"): string {
  return stage === "search" ? "Buscando avisos…" : "Leyendo lo que escribiste…";
}

function sentText({ message, resume }: RunInput): string {
  return resume?.answer ?? message;
}

function isAnswering(phase: RunPhase, last: SentRun | undefined): boolean {
  if (phase.status === "question") return true;
  return isStopped(phase) && last?.resume !== undefined;
}

function holdsSentText(phase: RunPhase, last: SentRun | undefined): boolean {
  return isStopped(phase) && !last?.reopens && !last?.resume;
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
    return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function matchesOf(shortlist: ShortlistResult | undefined): Match[] {
  return shortlist?.result.status === "ranked" ? shortlist.result.matches : [];
}

function paidLine(line: string, charged: boolean | undefined): string {
  return charged ? `${line} Usaste ${creditCount(resultPrice)}.` : line;
}

function saleLine({ sales, charged }: SaleSelection): string {
  const { result } = sales;
  if (result.status === "no_listings") return "Aún no tenemos avisos en venta.";
  if (result.status === "nothing_fits") return "Ningún aviso en venta encaja.";
  const count = Math.min(result.matches.length, maxMatches);
  return paidLine(
    count === 1
      ? "Solo este aviso en venta encaja."
      : `Estos ${count} avisos en venta encajan mejor.`,
    charged,
  );
}

export function selectionLine(
  selection: SelectionState,
  districts: District[] = [],
): string | undefined {
  if (isSaleSelection(selection)) return saleLine(selection);
  const { needs, shortlist, charged, noMatch } = selection;
  const result = shortlist?.result;
  if (!result) return undefined;
  if (noMatch) return noMatch;
  if (result.status === "no_listings") return "Aún no tienes avisos.";
  if (result.status === "nothing_fits") return "Ningún aviso encaja.";
  const isFew =
    needs.homeKind !== undefined &&
    result.matches.length < matchConfig.fewMatches;
  const line = isFew
    ? fewMatchesText(result.matches.length, needs, districts)
    : result.matches.length === 1
      ? "Solo este aviso encaja."
      : `Estos ${Math.min(result.matches.length, maxMatches)} avisos encajan mejor.`;
  return paidLine(line, charged);
}

function turnSummaryLine(turn: ActiveTurn, districts: District[]): string {
  switch (turn.phase.status) {
    case "selection":
      return selectionLine(turn.phase.selection, districts) ?? "";
    case "unchanged":
      return nothingChanged;
    case "incomplete":
      return "Faltan datos para buscar.";
    case "refused":
      return someFit;
    case "failed":
    case "homes_unavailable":
      return "No se pudo.";
    case "signed_out":
      return sessionEnded;
    case "limited":
      return "Demasiados pedidos seguidos.";
    case "reload":
      return "Recarga la página.";
    case "question":
      return turn.phase.question;
    case "working":
      return workingLine(turn.phase.stage);
    case "idle":
      return "";
  }
}

function rankSelection(
  result: Extract<ChatResult, { status: "selection" }>,
  districts: District[],
): RentalSelection {
  const saved = storeNeeds(result.needs);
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
  const shortlist = {
    ...rankListings(
      {
        needs: result.needs,
        listings: [...own, ...result.homes],
        districts,
        rate: result.rate,
      },
      result.leftOut,
      maxListed,
    ),
    ...(result.alternatives && { alternatives: result.alternatives }),
  };
  return {
    needs: result.needs,
    shortlist,
    ownUnreadable: false,
    saveFailed: !saved,
    extractoUnavailable: result.extractoUnavailable,
  };
}

function selectionFrom(
  result: ChatResult,
  districts: District[],
): { selection: SelectionState; rate: ExchangeRate | null } | undefined {
  switch (result.status) {
    case "sales": {
      const { needs, sales, charge } = result;
      const saveFailed = charge === undefined && !storeNeeds(needs);
      return {
        selection: {
          needs,
          sales,
          saveFailed,
          charged: charge === "credit",
        },
        rate: typeof sales.rate === "string" ? null : sales.rate,
      };
    }
    case "selection":
      return {
        selection: withNoMatch(rankSelection(result, districts), districts),
        rate: result.rate,
      };
    case "shortlist":
    case "nothing": {
      const { needs, shortlist } = result;
      const { rate } = shortlist;
      const selection = {
        needs,
        shortlist,
        extractoUnavailable: false,
        saveFailed: false,
        ownUnreadable: false,
        charged: result.status === "shortlist" && result.charge === "credit",
      };
      return {
        selection: withNoMatch(selection, districts),
        rate: typeof rate === "string" ? null : rate,
      };
    }
    default:
      return undefined;
  }
}

function withNoMatch(
  selection: RentalSelection,
  districts: District[],
): RentalSelection {
  const { needs, shortlist } = selection;
  const status = shortlist?.result.status;
  const noneOfKind = status === "no_listings" && needs.homeKind !== undefined;
  if (status !== "nothing_fits" && !noneOfKind) return selection;
  const alternatives = shortlist?.alternatives ?? { districts: [] };
  return {
    ...selection,
    noMatch: noMatchText(needs, alternatives, districts),
  };
}

function rentalMatches(selection: SelectionState): Match[] {
  return isSaleSelection(selection) ? [] : matchesOf(selection.shortlist);
}

function comparisonFor(
  undoPoint: UndoPoint | undefined,
  needs: SearchNeeds,
  found: ReturnType<typeof selectionFrom>,
  districts: District[],
): ShortlistComparison | undefined {
  if (!undoPoint || isPurchase(needs) || isPurchase(undoPoint.needs))
    return undefined;
  if (!undoPoint.selection || !found) {
    return {
      changed: changedNeeds(undoPoint.needs, needs, districts),
      previous: undefined,
      dropped: [],
      sameOrder: false,
    };
  }
  return compareShortlists({
    before: undoPoint.needs,
    after: needs,
    previousMatches: rentalMatches(undoPoint.selection),
    matches: rentalMatches(found.selection),
    districts,
    rate: found.rate,
    hasShortlist:
      !isSaleSelection(found.selection) &&
      found.selection.shortlist !== undefined,
  });
}

function currentStoredNeeds(
  fallback: SearchNeeds | undefined,
): SearchNeeds | undefined {
  const stored = parseStoredNeeds(readStoredText());
  return stored.status === "saved" ? stored.needs : fallback;
}

function postRun(body: unknown, signal: AbortSignal): Promise<Response> {
  return fetch(chatPath, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });
}

async function creditsAfter(
  response: Response,
): Promise<ChatCredits | undefined> {
  if (!response.ok || !response.body)
    throw new Error("The needs cannot be restored");
  let credits: ChatCredits | undefined;
  for await (const event of readEvents(response.body)) {
    if (event.type === EventType.RUN_FINISHED) return credits;
    if (event.type === EventType.STATE_SNAPSHOT)
      credits = chatStateSchema.parse(event.snapshot).credits;
  }
  throw new Error("The needs cannot be restored");
}

export function useChat({
  initialDraft = "",
  savedNeeds: initialSavedNeeds,
  hasNeedsToSave,
  account,
  districts,
  onAccountChange,
}: {
  initialDraft?: string;
  savedNeeds?: SearchNeeds;
  hasNeedsToSave: boolean;
  account?: { mark: string; credits: ChatCredits; paid: boolean };
  districts: District[];
  onAccountChange: () => void;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [savedNeeds, setSavedNeeds] = useState<SearchNeeds | undefined>(
    initialSavedNeeds,
  );
  const [chosenOperation, setChosenOperation] = useState<Operation | undefined>(
    undefined,
  );
  const chosenOperationRef = useRef(chosenOperation);
  const mark = account?.mark;
  const inAccount = mark !== undefined;
  const [credits, setCredits] = useState(account?.credits);
  const [startingOver, setStartingOver] = useState(false);
  const [history, setHistory] = useState<TurnSummary[]>([]);
  const [current, setCurrent] = useState<ActiveTurn | undefined>(undefined);
  const [lastSelection, setLastSelection] = useState<
    SelectionState | undefined
  >(undefined);

  const threadIdRef = useRef<string | undefined>(undefined);
  const lastRunRef = useRef<SentRun | undefined>(undefined);
  const creditsRef = useRef(credits);
  const opensPaidRef = useRef(account?.paid === true);
  const activeRunRef = useRef<AbortController | undefined>(undefined);
  const currentRef = useRef<ActiveTurn | undefined>(undefined);
  const historyRef = useRef<TurnSummary[]>([]);
  const lastSelectionRef = useRef<SelectionState | undefined>(undefined);
  const savedNeedsRef = useRef<SearchNeeds | undefined>(initialSavedNeeds);
  const districtsRef = useRef(districts);
  const onAccountChangeRef = useRef(onAccountChange);

  useLayoutEffect(() => {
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
    chosenOperationRef.current = chosenOperation;
  }, [chosenOperation]);

  useLayoutEffect(() => {
    creditsRef.current = credits;
  }, [credits]);

  useEffect(() => {
    districtsRef.current = districts;
  }, [districts]);

  useEffect(() => {
    onAccountChangeRef.current = onAccountChange;
  }, [onAccountChange]);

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
      archivePrevious = false,
      undoPoint,
      reopens = false,
      pay = creditsRef.current !== undefined && showsPrice(creditsRef.current),
      retryOf,
    }: RunInput & {
      archivePrevious?: boolean;
      reopens?: boolean;
      retryOf?: SentRun;
    }) => {
      activeRunRef.current?.abort();
      const controller = new AbortController();
      activeRunRef.current = controller;

      if (!threadIdRef.current) threadIdRef.current = createId();
      const threadId = threadIdRef.current;
      const runId = createId();

      const shownNeeds = undoPoint?.needs ?? savedNeedsRef.current;
      const changedFrom = inAccount
        ? shownNeeds
        : currentStoredNeeds(shownNeeds);
      const stateNeeds = intent === "change" ? changedFrom : undefined;
      const visitorNeeds = reopens
        ? currentStoredNeeds(savedNeedsRef.current)
        : stateNeeds;
      const sent: SentRun = {
        intent,
        message,
        resume,
        reopens,
        pay,
        needsShown: retryOf ? retryOf.needsShown : savedNeedsRef.current,
        operation: retryOf ? retryOf.operation : chosenOperationRef.current,
      };
      const effectiveUndoPoint: UndoPoint | undefined =
        intent === "change" && stateNeeds
          ? {
              needs: stateNeeds,
              selection: undoPoint?.selection,
              history: undoPoint?.history ?? historyRef.current,
              turn: undoPoint?.turn,
            }
          : undefined;

      const keepText = () => {
        if (reopens) return;
        if (intent === "change") keepMessage(message, mark);
        else storeDescribed({ text: message }, mark);
      };
      const giveTextBack = () => {
        if (!reopens) setDraft((held) => held || sentText(sent));
      };
      const clearSentText = () => {
        if (reopens) return;
        setDraft((held) => (held.trim() === sentText(sent) ? "" : held));
      };
      keepText();

      if (archivePrevious && currentRef.current) {
        const previous = currentRef.current;
        const line = turnSummaryLine(previous, districtsRef.current);
        if (line) {
          const nextHistory = [
            ...historyRef.current,
            {
              id: previous.id,
              intent: previous.intent,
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
        : reopens
          ? currentRef.current?.asked
          : undefined;

      const reopened = reopens ? currentRef.current : undefined;
      const shownUnderstood: UnderstoodState | undefined =
        reopened?.understood ??
        (reopens && savedNeedsRef.current
          ? { draft: savedNeedsRef.current, uncovered: [], ignored: [] }
          : undefined);
      let stage: "read" | "search" = reopens ? "search" : "read";
      let latestUnderstood = shownUnderstood;
      let latestNotes = reopened?.notes ?? [];

      const nextTurn: ActiveTurn = {
        id: turnId,
        intent,
        text: message,
        asked,
        understood: latestUnderstood,
        notes: latestNotes,
        undoPoint: effectiveUndoPoint,
        phase: { status: "working", stage, slow: false },
      };
      currentRef.current = nextTurn;
      setCurrent(nextTurn);
      lastRunRef.current = { ...sent, undoPoint: effectiveUndoPoint };

      let sawResult = false;
      let finished = false;
      const stopAt = (phase: RunPhase) => {
        giveTextBack();
        updateCurrent((turn) => ({ ...turn, phase }));
      };
      const failCut = () => {
        stopAt({ status: "failed", stage: inAccount ? "search" : stage });
        if (inAccount) onAccountChangeRef.current();
      };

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
        const response = await postRun(
          {
            threadId,
            runId,
            messages:
              message && !reopens ? [{ role: "user", content: message }] : [],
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
            state: { needs: inAccount ? sent.needsShown : visitorNeeds },
            forwardedProps: {
              contract: chatContract,
              intent: reopens ? "show" : intent,
              ...(!reopens && sent.operation && { operation: sent.operation }),
              ...(inAccount && {
                account: mark,
                pay: sent.pay,
                retry: retryOf !== undefined,
              }),
            },
          },
          controller.signal,
        );

        if (activeRunRef.current !== controller) return;

        if (response.status === 429) {
          stopAt({ status: "limited" });
          return;
        }
        if (response.status === 401) {
          keepText();
          stopAt({ status: "signed_out" });
          return;
        }
        if (response.status === 409) {
          keepText();
          stopAt({ status: "reload" });
          return;
        }
        if (!response.ok || !response.body) return failCut();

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
            if (!parsed.success) return failCut();
            if (parsed.data.credits) setCredits(parsed.data.credits);
            if (parsed.data.understood) {
              latestUnderstood = parsed.data.understood;
              latestNotes = [];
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
              storeDescribed(
                {
                  text: message,
                  ...(latestUnderstood && {
                    reading: { status: "read", ...latestUnderstood },
                  }),
                },
                mark,
              );
              clearSentText();
              updateCurrent((turn) => ({
                ...turn,
                phase: { status: "incomplete", missing: result.missing },
              }));
              continue;
            }

            if (result.status === "unchanged") {
              forgetKeptMessage(mark);
              clearSentText();
              updateCurrent((turn) => ({
                ...turn,
                notes: latestNotes,
                phase: { status: "unchanged", notes: latestNotes },
              }));
              continue;
            }

            const found = selectionFrom(result, districtsRef.current);
            if (inAccount) onAccountChangeRef.current();
            if (!reopens && !found?.selection.saveFailed) forgetDescribed(mark);
            if (!reopens) forgetKeptMessage(mark);
            setSavedNeeds(result.needs);
            savedNeedsRef.current = result.needs;
            chosenOperationRef.current = undefined;
            setChosenOperation(undefined);
            setStartingOver(false);
            const comparison = comparisonFor(
              effectiveUndoPoint,
              result.needs,
              found,
              districtsRef.current,
            );
            if (result.status === "homes_unavailable") {
              stopAt({ status: "homes_unavailable" });
              continue;
            }
            clearSentText();
            if (result.status === "refused") {
              updateCurrent((turn) => ({
                ...turn,
                phase: {
                  status: "refused",
                  reason: result.reason,
                  comparison,
                  notes: latestNotes,
                },
              }));
              continue;
            }
            if (!found) continue;
            const { selection } = found;
            lastSelectionRef.current = selection;
            setLastSelection(selection);
            updateCurrent((turn) => ({
              ...turn,
              understood: latestUnderstood,
              notes: latestNotes,
              phase: {
                status: "selection",
                selection,
                comparison,
                notes: latestNotes,
              },
            }));
            continue;
          }

          if (event.type === EventType.RUN_ERROR) {
            finished = true;
            stopAt({
              status: "failed",
              stage: event.code === "search_failed" ? "search" : "read",
            });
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
              clearSentText();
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
            if (!sawResult) failCut();
            return;
          }
        }

        if (!finished) failCut();
      } catch {
        if (activeRunRef.current === controller) failCut();
      } finally {
        clearTimers();
      }
    },
    [inAccount, mark, updateCurrent],
  );

  useEffect(() => {
    if (opensPaidRef.current)
      void run({ intent: "show", message: "", reopens: true, pay: false });
  }, [run]);

  const retry = useCallback(() => {
    const last = lastRunRef.current;
    if (!last) return;
    void run({ ...last, retryOf: last });
  }, [run]);

  const openHomes = useCallback(() => {
    const active = currentRef.current;
    void run({
      intent: active?.intent ?? "show",
      message: active?.text ?? "",
      undoPoint: active?.undoPoint,
      reopens: true,
    });
  }, [run]);

  const sendSuggestion = useCallback(
    (message: string) => {
      const baseNeeds = savedNeedsRef.current;
      if (!baseNeeds || currentRef.current?.phase.status === "working") return;
      void run({
        intent: "change",
        message,
        archivePrevious: true,
        undoPoint: {
          needs: baseNeeds,
          selection: lastSelectionRef.current,
          history: historyRef.current,
          turn: currentRef.current,
        },
      });
    },
    [run],
  );

  const submit = useCallback(() => {
    const written = draft.trim();
    const active = currentRef.current;
    if (!written || active?.phase.status === "working") return;
    setDraft("");

    if (active?.phase.status === "question") {
      void run({
        intent: active.intent,
        message: active.text,
        undoPoint: active.undoPoint,
        resume: {
          interruptId: active.phase.interruptId,
          question: active.phase.question,
          answer: written,
        },
      });
      return;
    }

    const stopped = active !== undefined && isStopped(active.phase);
    const last = lastRunRef.current;
    const repeats = stopped && last !== undefined && !last.reopens;
    if (repeats && written === sentText(last)) return retry();
    if (repeats && active.phase.status !== "homes_unavailable") {
      void run({
        intent: last.intent,
        message: last.resume ? last.message : written,
        resume: last.resume && { ...last.resume, answer: written },
        undoPoint: last.undoPoint,
      });
      return;
    }

    const archivePrevious = active !== undefined && !stopped;
    const shownNeeds = startingOver ? undefined : savedNeedsRef.current;
    const baseNeeds =
      inAccount || !shownNeeds ? shownNeeds : currentStoredNeeds(shownNeeds);
    if (!baseNeeds) {
      void run({ intent: "describe", message: written, archivePrevious });
      return;
    }
    void run({
      intent: "change",
      message: written,
      archivePrevious,
      undoPoint: {
        needs: baseNeeds,
        selection: lastSelectionRef.current,
        history: historyRef.current,
        turn: stopped ? undefined : active,
      },
    });
  }, [draft, inAccount, retry, run, startingOver]);

  const restoreInAccount = useCallback(
    async (needs: SearchNeeds) => {
      activeRunRef.current?.abort();
      const controller = new AbortController();
      activeRunRef.current = controller;
      const timer = setTimeout(() => controller.abort(), chatTimers.runWaitMs);
      try {
        const response = await postRun(
          {
            threadId: threadIdRef.current ?? createId(),
            runId: createId(),
            messages: [],
            state: { needs },
            forwardedProps: {
              contract: chatContract,
              intent: "restore",
              account: mark,
            },
          },
          controller.signal,
        );
        if (response.status === 401) return "signed_out";
        if (response.status === 409) return "reload";
        setCredits(await creditsAfter(response));
        return "restored";
      } finally {
        clearTimeout(timer);
      }
    },
    [mark],
  );

  const undo = useCallback(async () => {
    const point = currentRef.current?.undoPoint;
    if (!point) return;
    if (inAccount) {
      const outcome = await restoreInAccount(point.needs);
      if (outcome !== "restored") {
        updateCurrent((turn) => ({ ...turn, phase: { status: outcome } }));
        return;
      }
      onAccountChangeRef.current();
    } else if (!storeNeeds(point.needs)) {
      throw new Error("The browser does not allow saving");
    }
    setSavedNeeds(point.needs);
    savedNeedsRef.current = point.needs;
    chosenOperationRef.current = undefined;
    setChosenOperation(undefined);
    if (!point.selection) {
      lastSelectionRef.current = undefined;
      setLastSelection(undefined);
      historyRef.current = [];
      setHistory([]);
      setCurrent(undefined);
      currentRef.current = undefined;
      return;
    }
    lastSelectionRef.current = point.selection;
    setLastSelection(point.selection);
    historyRef.current = point.history;
    setHistory(point.history);
    const restored: ActiveTurn = point.turn ?? {
      id: currentRef.current?.id ?? createId(),
      intent: "show",
      text: "",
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
  }, [inAccount, restoreInAccount, updateCurrent]);

  const startOver = useCallback(() => {
    activeRunRef.current?.abort();
    setStartingOver(true);
    setHistory([]);
    setCurrent(undefined);
    currentRef.current = undefined;
    setLastSelection(undefined);
    lastSelectionRef.current = undefined;
    setDraft("");
    forgetKeptMessage(mark);
    forgetDescribed(mark);
  }, [mark]);

  const write = useCallback(
    (text: string) => {
      setDraft(text);
      const active = currentRef.current;
      if (active && isAnswering(active.phase, lastRunRef.current)) return;
      const replacesDescribed = !active || isStopped(active.phase);
      if (savedNeeds || hasNeedsToSave) {
        if (replacesDescribed) forgetDescribed(mark);
        keepMessage(text, mark);
        return;
      }
      if (replacesDescribed) storeDescribed({ text: text.trim() }, mark);
    },
    [hasNeedsToSave, mark, savedNeeds],
  );

  const keepForForm = useCallback(() => {
    const active = currentRef.current;
    if (active && active.intent !== "describe") return;
    const written = draft.trim();
    const described =
      active && !holdsSentText(active.phase, lastRunRef.current)
        ? active.text
        : written;
    if (!described) return;
    storeDescribed(
      {
        text: described,
        ...(active?.understood &&
          described === active.text && {
            reading: { status: "read", ...active.understood },
          }),
      },
      mark,
    );
  }, [draft, mark]);

  const chooseOperation = useCallback((operation: Operation) => {
    chosenOperationRef.current = operation;
    setChosenOperation(operation);
  }, []);

  return {
    operation:
      chosenOperation ??
      operationOf((startingOver ? undefined : savedNeeds) ?? {}),
    chooseOperation,
    credits,
    savedNeeds: startingOver ? undefined : savedNeeds,
    hasSavedNeeds: savedNeeds !== undefined,
    startingOver,
    draft,
    write,
    history,
    current,
    lastSelection,
    submit,
    retry,
    openHomes,
    sendSuggestion,
    undo,
    startOver,
    keepForForm,
  };
}
