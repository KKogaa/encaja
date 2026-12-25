"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/button";
import { TextLink } from "@/components/link";
import { DescribeNeeds, type Reader } from "./describe-needs";
import {
  readDescribed,
  storeDescribed,
  type Described,
} from "./described-storage";
import { parseStoredNeeds, readStoredText, type StoredNeeds } from "./storage";

const subscribeToNothing = () => () => {};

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
      <TextLink href="/necesidades" layout="centered">
        Cambiar lo que necesito
      </TextLink>
    </div>
  );
}

export function StartNeeds({
  account,
  reader,
}: {
  account?: StoredNeeds;
  reader: Reader;
}) {
  const router = useRouter();
  const stored = useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
  const inAccount = account?.status === "saved";
  const inBrowser =
    stored === undefined ? undefined : parseStoredNeeds(stored).status;
  const unreadable = !inAccount && inBrowser === "unreadable";
  useEffect(() => {
    if (unreadable) router.replace("/necesidades");
  }, [unreadable, router]);

  if (inAccount) return <SavedNeeds optionsHref="/opciones" />;
  if (inBrowser === undefined || unreadable) return <DescribeBoxPlaceholder />;
  const needsSavingToAccount = account !== undefined;
  if (inBrowser === "saved")
    return (
      <SavedNeeds
        optionsHref={needsSavingToAccount ? "/necesidades" : "/opciones"}
      />
    );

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
