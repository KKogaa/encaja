"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Hint, Label, Textarea } from "@/components/field";
import { TextButton, TextLink } from "@/components/link";
import type { District } from "@/modules/districts/schema";
import type { Needs } from "@/modules/needs/schema";
import type { Explain } from "@/modules/shortlist/matches";
import { Composer } from "./composer";
import type { ChatCredits } from "./contract";
import { CostHint, showOptionsLabel } from "./cost";
import { CollapsedTurn, Turn, type AccountTurn } from "./turn";
import { SavedNeedsCard } from "./understood";
import { useChat } from "./use-chat";

export type ChatAccount = AccountTurn & {
  mark: string;
  credits: ChatCredits;
  paid: boolean;
};

export function Chat({
  initialText = "",
  initialAdjustment = "",
  savedNeeds,
  account,
  maxTextLength,
  districts,
  explain,
  onTalking,
}: {
  initialText?: string;
  initialAdjustment?: string;
  savedNeeds?: Needs;
  account?: ChatAccount;
  maxTextLength: number;
  districts: District[];
  explain: Explain;
  onTalking?: () => void;
}) {
  const router = useRouter();
  const chat = useChat({
    initialText,
    initialAdjustment,
    savedNeeds,
    account,
    districts,
    onIncomplete: (hasSavedNeeds) =>
      router.push(hasSavedNeeds ? "/necesidades?editar=1" : "/necesidades"),
    onAccountChange: router.refresh,
  });

  function submitDescribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chat.text.trim()) return;
    onTalking?.();
    chat.send();
  }

  function submitFollowUp() {
    if (!chat.adjustment.trim()) return;
    onTalking?.();
    chat.adjust();
  }

  if (chat.talking && chat.current) {
    const showComposer =
      chat.current.phase.status === "selection" ||
      chat.current.phase.status === "unchanged";
    const nothingFits =
      chat.lastSelection?.shortlist?.result.status === "nothing_fits";

    return (
      <div data-conversation="" className="flex flex-1 flex-col">
        <section
          role="region"
          aria-label="Búsqueda de opciones"
          className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-3 px-5 pt-4 pb-6 md:gap-3.5 md:px-8 md:pt-8 md:pb-7"
        >
          {chat.history.map((turn) => (
            <CollapsedTurn key={turn.id} turn={turn} />
          ))}
          <Turn
            turn={chat.current}
            fallbackSelection={chat.lastSelection}
            hasSavedNeeds={chat.hasSavedNeeds}
            districts={districts}
            explain={explain}
            maxTextLength={maxTextLength}
            account={account}
            credits={chat.credits}
            onAnswer={chat.answer}
            onRetry={chat.retry}
            onOpenHomes={chat.openHomes}
            onUndo={chat.undo}
            onFillForm={chat.keepForForm}
          />
          {chat.current.intent === "show" && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <TextButton type="button" onClick={chat.startOver}>
                Empezar de nuevo
              </TextButton>
              <TextLink href="/creditos" layout="standalone">
                Cuánto cuesta
              </TextLink>
            </div>
          )}
        </section>
        {showComposer && (
          <Composer
            value={chat.adjustment}
            onChange={chat.setAdjustment}
            onSubmit={submitFollowUp}
            maxTextLength={maxTextLength}
            placeholder={
              nothingFits ? "Más presupuesto" : "Menos área, pero más barato"
            }
            credits={chat.credits}
          />
        )}
      </div>
    );
  }

  if (chat.savedNeeds) {
    return (
      <div className="space-y-4">
        <SavedNeedsCard needs={chat.savedNeeds} districts={districts} />
        <ButtonLink href="/opciones">Ver mis opciones</ButtonLink>
        <Composer
          value={chat.adjustment}
          onChange={chat.setAdjustment}
          onSubmit={submitFollowUp}
          maxTextLength={maxTextLength}
          sticky={false}
          kind="secondary"
          showAiNotice
          credits={chat.credits}
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <TextLink href="/necesidades" layout="standalone">
            Cambiar lo que necesito
          </TextLink>
          <TextButton type="button" onClick={chat.startOver}>
            Empezar de nuevo
          </TextButton>
          <TextLink href="/creditos" layout="standalone">
            Cuánto cuesta
          </TextLink>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submitDescribe} className="space-y-4">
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
          {showOptionsLabel(chat.credits)}
        </Button>
        {chat.credits && <CostHint credits={chat.credits} firstList />}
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
