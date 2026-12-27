"use client";

import { PageTitle } from "@/components/page";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { statusTitles } from "./labels";
import type { PurchaseStatus } from "./schema";

const quickChecks = 24;
const quickWaitMs = 5_000;
const slowWaitMs = 30_000;

export type ReadStatus = (id: string) => Promise<PurchaseStatus | undefined>;

export function PurchaseTitle({ status }: { status: PurchaseStatus }) {
  const title = useRef<HTMLHeadingElement>(null);
  const announced = useRef(status);

  useEffect(() => {
    if (announced.current === status) return;
    announced.current = status;
    title.current?.focus();
  }, [status]);

  return (
    <PageTitle ref={title} tabIndex={-1}>
      {statusTitles[status]}
    </PageTitle>
  );
}

export function PendingUpdates({
  id,
  readStatus,
}: {
  id: string;
  readStatus: ReadStatus;
}) {
  const { refresh } = useRouter();

  useEffect(() => {
    let checks = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function schedule() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      timer = setTimeout(
        check,
        checks < quickChecks ? quickWaitMs : slowWaitMs,
      );
    }

    async function check() {
      checks += 1;
      try {
        const status = await readStatus(id);
        if (!stopped && status !== "pending") refresh();
      } catch (cause) {
        console.warn("The purchase cannot be read again", cause);
      }
      schedule();
    }

    function followTab() {
      clearTimeout(timer);
      if (!document.hidden) void check();
    }

    schedule();
    document.addEventListener("visibilitychange", followTab);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", followTab);
    };
  }, [id, readStatus, refresh]);

  return (
    <p className="w-full text-sm text-muted">Esta página se actualiza sola.</p>
  );
}
