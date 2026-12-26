"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/button";
import { TextLink } from "@/components/link";
import { Chat, type ChatAccount } from "@/modules/chat/chat";
import { readKeptMessage } from "@/modules/chat/kept-message";
import type { District } from "@/modules/districts/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { readDescribed } from "./described-storage";
import { parseStoredNeeds, type StoredNeeds } from "./storage";
import { useStoredText } from "./use-stored-text";

function DescribeBoxPlaceholder() {
  return (
    <div className="min-h-78">
      <p role="status" className="sr-only">
        Cargando…
      </p>
    </div>
  );
}

function NeedsToSave() {
  return (
    <div className="space-y-2">
      <ButtonLink href="/necesidades">Ver mis opciones</ButtonLink>
      <div className="flex flex-wrap justify-center gap-x-6 md:justify-start">
        <TextLink href="/necesidades" layout="standalone">
          Cambiar lo que necesito
        </TextLink>
        <TextLink href="/creditos" layout="standalone">
          Cuánto cuesta
        </TextLink>
      </div>
    </div>
  );
}

export function StartNeeds({
  account,
  maxTextLength,
  districts,
  explain,
}: {
  account?: ChatAccount & { needs: StoredNeeds };
  maxTextLength: number;
  districts: District[];
  explain: Explain;
}) {
  const router = useRouter();
  const stored = useStoredText();
  const [talking, setTalking] = useState(false);
  const inAccount =
    account?.needs.status === "saved" ? account.needs.needs : undefined;
  const inBrowser = stored === undefined ? undefined : parseStoredNeeds(stored);
  const unreadable =
    !inAccount && !talking && inBrowser?.status === "unreadable";
  useEffect(() => {
    if (unreadable) router.replace("/necesidades");
  }, [unreadable, router]);

  if (!inBrowser || unreadable) return <DescribeBoxPlaceholder />;
  const onlyInBrowser =
    inBrowser.status === "saved" ? inBrowser.needs : undefined;
  if (account && !inAccount && !talking && onlyInBrowser)
    return <NeedsToSave />;

  return (
    <Chat
      initialText={readDescribed(account?.mark)?.text}
      initialAdjustment={readKeptMessage(account?.mark)}
      savedNeeds={account ? inAccount : onlyInBrowser}
      account={account}
      maxTextLength={maxTextLength}
      districts={districts}
      explain={explain}
      onTalking={() => setTalking(true)}
    />
  );
}
