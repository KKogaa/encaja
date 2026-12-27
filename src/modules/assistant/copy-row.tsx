"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/button";

const copyLabels = {
  idle: "Copiar",
  copied: "Copiado",
  failed: "Cópialo a mano",
};

export function CopyRow({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<keyof typeof copyLabels>("idle");
  const shown = useRef<HTMLElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch (error) {
      console.warn("The browser does not allow copying", error);
      setState("failed");
      if (shown.current) getSelection()?.selectAllChildren(shown.current);
    }
  }

  return (
    <div className="space-y-1 py-3">
      <span className="font-bold">{label}</span>
      <div className="flex items-center justify-between gap-3 rounded-control border border-line py-1 pr-1 pl-3.5">
        <code ref={shown} className="block text-sm break-all select-all">
          {value}
        </code>
        <Button
          type="button"
          kind="quiet"
          icon="copy"
          compact
          aria-label={`${copyLabels[state]}: ${label}`}
          onClick={copy}
        >
          {copyLabels[state]}
        </Button>
      </div>
    </div>
  );
}
