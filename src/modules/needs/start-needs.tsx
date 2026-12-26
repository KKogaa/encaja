"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/button";
import { TextLink } from "@/components/link";
import { Chat } from "@/modules/chat/chat";
import { readKeptMessage } from "@/modules/chat/kept-message";
import type { District } from "@/modules/districts/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { DescribeNeeds, type Reader } from "./describe-needs";
import {
  readDescribed,
  storeDescribed,
  type Described,
} from "./described-storage";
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

function SavedNeeds({ optionsHref }: { optionsHref: string }) {
  return (
    <div className="space-y-2">
      <ButtonLink href={optionsHref}>Ver mis opciones</ButtonLink>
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
  reader,
  districts,
  explain,
}: {
  account?: StoredNeeds;
  reader: Reader;
  districts: District[];
  explain: Explain;
}) {
  const router = useRouter();
  const stored = useStoredText();
  const [talking, setTalking] = useState(false);
  const inAccount = account?.status === "saved";
  const inBrowser =
    stored === undefined ? undefined : parseStoredNeeds(stored).status;
  const unreadable = !inAccount && !talking && inBrowser === "unreadable";
  useEffect(() => {
    if (unreadable) router.replace("/necesidades");
  }, [unreadable, router]);

  if (inAccount) return <SavedNeeds optionsHref="/opciones" />;
  if (stored === undefined || unreadable) return <DescribeBoxPlaceholder />;
  const needsSavingToAccount = account !== undefined;
  const parsed = parseStoredNeeds(stored);

  if (!needsSavingToAccount) {
    return (
      <Chat
        initialText={readDescribed()?.text}
        initialAdjustment={readKeptMessage()}
        savedNeeds={parsed.status === "saved" ? parsed.needs : undefined}
        maxTextLength={reader.maxTextLength}
        districts={districts}
        explain={explain}
        onTalking={() => setTalking(true)}
      />
    );
  }

  if (!talking && parsed.status === "saved")
    return <SavedNeeds optionsHref="/necesidades" />;

  function open(described: Described) {
    storeDescribed(described);
    router.push("/necesidades");
  }

  return (
    <DescribeNeeds
      reader={reader}
      initialText={readDescribed()?.text}
      onDone={open}
    />
  );
}
