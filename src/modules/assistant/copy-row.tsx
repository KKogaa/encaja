"use client";

import { useRef, useState } from "react";
import { TextButton } from "@/components/link";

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
      <div className="flex items-center justify-between gap-4">
        <span className="font-bold">{label}</span>
        <TextButton
          type="button"
          aria-label={`${copyLabels[state]}: ${label}`}
          onClick={copy}
        >
          {copyLabels[state]}
        </TextButton>
      </div>
      <code ref={shown} className="block w-fit text-sm break-all select-all">
        {value}
      </code>
    </div>
  );
}
