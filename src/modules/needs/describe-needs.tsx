"use client";

import { useRef, useState, type FormEvent } from "react";
import { type DescribeRequest, type ReadNeeds, type Reading } from "./reading";

export type Read = (request: DescribeRequest) => Promise<Reading>;

/** How a description is read, and how long it may be. */
export type Reader = { read: Read; maxTextLength: number };

/** What the renter wrote and, when the model read it, what it understood. */
export type Described = { text: string; reading?: ReadNeeds };

type Turn =
  | { status: "writing" | "reading" | "failed" }
  | { status: "asking"; question: string };

const primary =
  "bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60";
const secondary = "w-full py-2 underline";
const boxClass = "w-full rounded border border-current/30 bg-transparent p-3";

export function DescribeNeeds({
  reader: { read, maxTextLength },
  onDone,
}: {
  reader: Reader;
  onDone: (described: Described) => void;
}) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const [turn, setTurn] = useState<Turn>({ status: "writing" });
  const question = turn.status === "asking" ? turn.question : undefined;
  const failed = turn.status === "failed";
  const reading = turn.status === "reading";
  // A reading that arrives after the renter left must not change their form.
  const skipped = useRef(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const followUp = question ? { question, answer } : undefined;
    setTurn({ status: "reading" });
    try {
      const result = await read({ text, followUp });
      if (skipped.current) return;
      if (result.status === "read") return onDone({ text, reading: result });
      setTurn(
        result.status === "question"
          ? { status: "asking", question: result.question }
          : result,
      );
    } catch (error) {
      console.warn("The description cannot be read", error);
      setTurn({ status: "failed" });
    }
  }

  function edit(value: string) {
    setText(value);
    setAnswer("");
    setTurn({ status: "writing" });
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="description" className="block font-medium">
          Cuéntalo con tus palabras
        </label>
        <textarea
          id="description"
          aria-describedby="description-hint"
          value={text}
          onChange={(event) => edit(event.target.value)}
          readOnly={reading}
          maxLength={maxTextLength}
          rows={4}
          placeholder="2 cuartos en Lince, máximo 2500, ojalá con balcón"
          className={boxClass}
        />
        <p id="description-hint" className="text-sm">
          Una IA en EE. UU. leerá tu texto.
        </p>
      </div>
      {question && (
        <label className="block space-y-2">
          <span className="block font-medium">{question}</span>
          <input
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            maxLength={maxTextLength}
            className={boxClass}
          />
        </label>
      )}
      {failed && <p role="alert">No pudimos leerlo.</p>}
      <div className="flex flex-col gap-2">
        <button
          type="submit"
          disabled={reading || !text.trim() || (!!question && !answer.trim())}
          className={failed ? `order-2 ${secondary}` : primary}
        >
          {reading ? "Leyendo…" : failed ? "Reintentar" : "Continuar"}
        </button>
        <button
          type="button"
          onClick={() => {
            skipped.current = true;
            onDone({ text });
          }}
          className={failed ? primary : secondary}
        >
          Llenar el formulario
        </button>
      </div>
    </form>
  );
}
