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
import { storeNeeds } from "@/modules/needs/storage";
import { rankListings } from "@/modules/shortlist/rank-listings";
import type { ShortlistResult } from "@/modules/shortlist/schema";
import { chatTimers } from "./client-config";
import {
  chatContract,
  chatPath,
  chatStateSchema,
  type ChatResult,
  type UnderstoodState,
} from "./contract";
import { readEvents } from "./events";

export type RunPhase =
  | { status: "idle" }
  | { status: "working"; stage: "read" | "search"; slow: boolean }
  | { status: "question"; interruptId: string; question: string }
  | { status: "incomplete"; missing: ("budget" | "districts")[] }
  | {
      status: "selection";
      needs: Needs;
      shortlist: ShortlistResult | undefined;
      extractoUnavailable: boolean;
      saveFailed: boolean;
      ownUnreadable: boolean;
    }
  | { status: "failed"; stage: "read" | "search" }
  | { status: "limited" }
  | { status: "reload" };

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

function rankSelection(
  result: Extract<ChatResult, { status: "selection" }>,
  districts: District[],
): {
  shortlist: ShortlistResult | undefined;
  ownUnreadable: boolean;
  saveFailed: boolean;
} {
  const saved = storeNeeds(result.needs);
  if (saved) forgetDescribed();
  const stored = numberedListings(parseStoredListings(readStoredListings()));
  if (stored.status === "unreadable") {
    return {
      shortlist: undefined,
      ownUnreadable: true,
      saveFailed: !saved,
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
    shortlist,
    ownUnreadable: false,
    saveFailed: !saved,
  };
}

export function useChat({
  initialText = "",
  districts,
  onIncomplete,
}: {
  initialText?: string;
  districts: District[];
  onIncomplete: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [talking, setTalking] = useState(false);
  const [asked, setAsked] = useState<{ question: string; answer: string }>();
  const [understood, setUnderstood] = useState<UnderstoodState>();
  const [phase, setPhase] = useState<RunPhase>({ status: "idle" });

  const threadIdRef = useRef<string | undefined>(undefined);
  const lastResumeRef = useRef<ResumeInput | undefined>(undefined);
  const activeRunRef = useRef<AbortController | undefined>(undefined);
  const districtsRef = useRef(districts);
  const onIncompleteRef = useRef(onIncomplete);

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

  const run = useCallback(async (message: string, resume?: ResumeInput) => {
    activeRunRef.current?.abort();
    const controller = new AbortController();
    activeRunRef.current = controller;

    if (!threadIdRef.current) threadIdRef.current = createId();
    const threadId = threadIdRef.current;
    const runId = createId();

    storeDescribed({ text: message });
    setTalking(true);
    lastResumeRef.current = resume;
    if (resume) {
      setAsked({ question: resume.question, answer: resume.answer });
    }
    setPhase({ status: "working", stage: "read", slow: false });

    let stage: "read" | "search" = "read";
    let sawHomes = false;
    let finished = false;
    let latestUnderstood: UnderstoodState | undefined;

    const slowTimer = setTimeout(() => {
      if (activeRunRef.current !== controller || sawHomes) return;
      setPhase((current) =>
        current.status === "working" ? { ...current, slow: true } : current,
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
          forwardedProps: { contract: chatContract },
        }),
        signal: controller.signal,
      });

      if (activeRunRef.current !== controller) return;

      if (response.status === 429) {
        setPhase({ status: "limited" });
        return;
      }
      if (response.status === 409) {
        storeDescribed({ text: message });
        setPhase({ status: "reload" });
        return;
      }
      if (!response.ok || !response.body) {
        setPhase({ status: "failed", stage });
        return;
      }

      for await (const event of readEvents(response.body)) {
        if (activeRunRef.current !== controller) return;

        if (event.type === EventType.STEP_STARTED) {
          stage = event.stepName === "search" ? "search" : "read";
          setPhase((current) =>
            current.status === "working" ? { ...current, stage } : current,
          );
          continue;
        }

        if (event.type === EventType.STATE_SNAPSHOT) {
          const parsed = chatStateSchema.safeParse(event.snapshot);
          if (!parsed.success) {
            setPhase({ status: "failed", stage });
            return;
          }
          if (parsed.data.understood) {
            latestUnderstood = parsed.data.understood;
            setUnderstood(parsed.data.understood);
          }
          const result = parsed.data.result;
          if (!result) continue;
          sawHomes = true;
          clearTimeout(slowTimer);

          if (result.status === "incomplete") {
            storeDescribed({
              text: message,
              ...(latestUnderstood && {
                reading: { status: "read", ...latestUnderstood },
              }),
            });
            setPhase({ status: "incomplete", missing: result.missing });
            onIncompleteRef.current();
            continue;
          }

          const ranked = rankSelection(result, districtsRef.current);
          setPhase({
            status: "selection",
            needs: result.needs,
            extractoUnavailable: result.extractoUnavailable,
            ...ranked,
          });
          continue;
        }

        if (event.type === EventType.RUN_ERROR) {
          finished = true;
          setPhase({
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
          if (interrupt?.message) {
            setPhase({
              status: "question",
              interruptId: interrupt.id,
              question: interrupt.message,
            });
            return;
          }
          if (!sawHomes) {
            setPhase({ status: "failed", stage });
          }
          return;
        }
      }

      if (!finished) {
        setPhase({ status: "failed", stage });
      }
    } catch {
      if (activeRunRef.current !== controller) return;
      setPhase({ status: "failed", stage });
    } finally {
      clearTimers();
    }
  }, []);

  const send = useCallback(
    (nextText?: string) => {
      const chosen = (nextText ?? text).trim();
      if (!chosen) return;
      setText(chosen);
      setAsked(undefined);
      setUnderstood(undefined);
      void run(chosen);
    },
    [run, text],
  );

  const answer = useCallback(
    (reply: string) => {
      const clean = reply.trim();
      if (phase.status !== "question" || !clean) return;
      void run(text.trim(), {
        interruptId: phase.interruptId,
        question: phase.question,
        answer: clean,
      });
    },
    [phase, run, text],
  );

  const retry = useCallback(() => {
    const clean = text.trim();
    if (!clean) return;
    void run(clean, lastResumeRef.current);
  }, [run, text]);

  const keepForForm = useCallback(() => {
    const clean = text.trim();
    if (!clean) return;
    storeDescribed({
      text: clean,
      ...(understood && { reading: { status: "read", ...understood } }),
    });
  }, [text, understood]);

  return {
    talking,
    text,
    setText,
    asked,
    understood,
    phase,
    send,
    answer,
    retry,
    keepForForm,
  };
}
