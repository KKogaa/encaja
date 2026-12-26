"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { TextButton, TextLink } from "@/components/link";
import { WaitNotice, waitClass } from "@/components/notice";

import { Button } from "@/components/button";
import { Hint, Input, Label, Textarea } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { storeDescribed, type Described } from "./described-storage";
import type { DescribeRequest, Reading } from "./reading";

export type Read = (request: DescribeRequest) => Promise<Reading>;

/** How a description is read, and how long it may be. */
export type Reader = { read: Read; maxTextLength: number };

type Turn =
  | { status: "writing" | "reading" | "failed" | "reload" }
  | { status: "asking"; question: string };

export function DescribeNeeds({
  reader: { read, maxTextLength },
  initialText = "",
  onDone,
}: {
  reader: Reader;
  initialText?: string;
  onDone: (described: Described) => void;
}) {
  const [text, setText] = useState(initialText);
  const [answer, setAnswer] = useState("");
  const [turn, setTurn] = useState<Turn>({ status: "writing" });
  const question = turn.status === "asking" ? turn.question : undefined;
  const failed = turn.status === "failed";
  const reload = turn.status === "reload";
  const reading = turn.status === "reading";
  // A reading that arrives after the renter left must not change their form.
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const followUp = question ? { question, answer } : undefined;
    setTurn({ status: "reading" });
    try {
      const result = await read({ text, followUp });
      if (left.current) return;
      if (result.status === "read") return onDone({ text, reading: result });
      setTurn(
        result.status === "question"
          ? { status: "asking", question: result.question }
          : result,
      );
    } catch (error) {
      if (unstable_isUnrecognizedActionError(error)) {
        storeDescribed({ text });
        return setTurn({ status: "reload" });
      }
      console.warn("The description cannot be read", error);
      setTurn({ status: "failed" });
    }
  }

  function edit(value: string) {
    setText(value);
    setAnswer("");
    setTurn({ status: "writing" });
  }

  function skip() {
    left.current = true;
    onDone({ text });
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="description">Cuéntalo con tus palabras</Label>
        <Textarea
          id="description"
          aria-describedby="description-hint"
          value={text}
          onChange={(event) => edit(event.target.value)}
          readOnly={reading}
          maxLength={maxTextLength}
          rows={4}
          placeholder="2 cuartos en Lince, máximo 2500, ojalá con balcón"
        />
        <Hint id="description-hint">Una IA en EE. UU. leerá tu texto.</Hint>
      </div>
      {question && (
        <label className="block space-y-2">
          <span role="alert" className={`block ${waitClass}`}>
            {question}
          </span>
          <Input
            autoFocus
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            maxLength={maxTextLength}
            className="w-full"
          />
        </label>
      )}
      {failed && <ErrorNotice>No pudimos leerlo.</ErrorNotice>}
      {reload && (
        <WaitNotice role="alert">
          Actualizamos encaja. Recarga la página: tu texto se conserva.
        </WaitNotice>
      )}
      <div className="flex flex-col gap-2 md:items-start">
        {reload ? (
          <Button type="button" onClick={() => window.location.reload()}>
            Recargar
          </Button>
        ) : (
          <>
            {failed && (
              <Button type="button" onClick={skip}>
                Llenar el formulario
              </Button>
            )}
            <Button
              type="submit"
              kind={failed ? "secondary" : "primary"}
              disabled={
                reading || !text.trim() || (!!question && !answer.trim())
              }
            >
              {reading ? "Leyendo…" : failed ? "Reintentar" : "Continuar"}
            </Button>
            {!failed && (
              <div className="flex flex-wrap justify-center gap-x-6 md:justify-start">
                <TextButton type="button" layout="standalone" onClick={skip}>
                  Llenar el formulario
                </TextButton>
                <TextLink href="/creditos" layout="standalone">
                  Cuánto cuesta
                </TextLink>
              </div>
            )}
          </>
        )}
      </div>
    </form>
  );
}
