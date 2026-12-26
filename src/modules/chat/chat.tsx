"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Button } from "@/components/button";
import { Hint, Label, Textarea } from "@/components/field";
import { TextLink } from "@/components/link";
import type { District } from "@/modules/districts/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { Turn } from "./turn";
import { useChat } from "./use-chat";

export function Chat({
  initialText = "",
  maxTextLength,
  districts,
  explain,
  onTalking,
}: {
  initialText?: string;
  maxTextLength: number;
  districts: District[];
  explain: Explain;
  onTalking?: () => void;
}) {
  const router = useRouter();
  const chat = useChat({
    initialText,
    districts,
    onIncomplete: () => router.push("/necesidades"),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chat.text.trim()) return;
    onTalking?.();
    chat.send();
  }

  if (chat.talking) {
    return (
      <section
        data-conversation=""
        role="region"
        aria-label="Búsqueda de opciones"
        className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-5 pt-4 pb-6 md:gap-3.5 md:px-8 md:pt-8 md:pb-7"
      >
        <Turn
          text={chat.text}
          asked={chat.asked}
          understood={chat.understood}
          phase={chat.phase}
          districts={districts}
          explain={explain}
          maxTextLength={maxTextLength}
          onAnswer={chat.answer}
          onRetry={chat.retry}
          onFillForm={chat.keepForForm}
        />
      </section>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="description">Cuéntalo con tus palabras</Label>
        <Textarea
          id="description"
          aria-describedby="description-hint"
          value={chat.text}
          onChange={(event) => chat.setText(event.target.value)}
          maxLength={maxTextLength}
          rows={4}
          placeholder="2 cuartos en Lince, máximo 2500, ojalá con balcón"
        />
        <Hint id="description-hint">Una IA en EE. UU. leerá tu texto.</Hint>
      </div>
      <div className="flex flex-col gap-2 md:items-start">
        <Button type="submit" disabled={!chat.text.trim()}>
          Ver mis opciones
        </Button>
        <div className="flex flex-wrap justify-center gap-x-6 md:justify-start">
          <TextLink
            href="/necesidades"
            layout="standalone"
            onClick={chat.keepForForm}
          >
            Llenar el formulario
          </TextLink>
          <TextLink href="/creditos" layout="standalone">
            Cuánto cuesta
          </TextLink>
        </div>
      </div>
    </form>
  );
}
