"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Chat, type ChatAccount } from "@/modules/chat/chat";
import { readKeptMessage } from "@/modules/chat/kept-message";
import type { District } from "@/modules/districts/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { readDescribed } from "./described-storage";
import { parseStoredNeeds, type StoredNeeds } from "./storage";
import { useStoredText } from "./use-stored-text";

function ChatPlaceholder() {
  return (
    <p role="status" className="sr-only">
      Cargando…
    </p>
  );
}

export function StartNeeds({
  account,
  alerts = false,
  maxTextLength,
  districts,
  explain,
}: {
  account?: ChatAccount & { needs: StoredNeeds };
  alerts?: boolean;
  maxTextLength: number;
  districts: District[];
  explain: Explain;
}) {
  const router = useRouter();
  const stored = useStoredText();
  const inAccount =
    account?.needs.status === "saved" ? account.needs.needs : undefined;
  const inBrowser = stored === undefined ? undefined : parseStoredNeeds(stored);
  const unreadable = !inAccount && inBrowser?.status === "unreadable";
  useEffect(() => {
    if (unreadable) router.replace("/necesidades");
  }, [unreadable, router]);

  if (!inBrowser || unreadable) return <ChatPlaceholder />;
  const onlyInBrowser =
    inBrowser.status === "saved" ? inBrowser.needs : undefined;
  const savedNeeds = account ? inAccount : onlyInBrowser;
  const described = readDescribed(account?.mark)?.text;
  const kept = readKeptMessage(account?.mark);

  return (
    <Chat
      initialDraft={savedNeeds ? kept || described : described || kept}
      savedNeeds={savedNeeds}
      needsToSave={account && onlyInBrowser}
      account={account}
      alerts={alerts}
      maxTextLength={maxTextLength}
      districts={districts}
      explain={explain}
    />
  );
}
