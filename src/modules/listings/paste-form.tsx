"use client";

import { Button } from "@/components/button";
import { FieldError, Hint, Label, Textarea, invalid } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import { useState, type FormEvent, type ReactNode } from "react";
import { actionsClass } from "./facts-form";
import type { Found, PastedReading, Rejection } from "./reading";

export type Reader = {
  read: (text: string) => Promise<PastedReading>;
  maxTextLength: number;
};

const problems: Record<Rejection | "failed" | "too_long", string> = {
  link_only: "No abrimos enlaces. Agrega el texto del aviso.",
  not_a_rental:
    "No se guardó: no parece un aviso de vivienda en alquiler o venta.",
  no_facts: "No se guardó: falta el precio, el distrito u otro dato.",
  too_long: "Es muy largo. Pega solo el texto del aviso.",
  failed: "No pudimos leerlo. Inténtalo de nuevo.",
};

export function PasteForm({
  reader: { read, maxTextLength },
  text,
  onText,
  onRead,
  children,
}: {
  reader: Reader;
  text: string;
  onText: (text: string) => void;
  onRead: (found: Found) => void;
  children?: ReactNode;
}) {
  const [problem, setProblem] = useState<keyof typeof problems>();
  const [reading, setReading] = useState(false);
  const textError =
    problem === "too_long" || problem === "link_only"
      ? problems[problem]
      : undefined;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim().length > maxTextLength) return setProblem("too_long");
    setProblem(undefined);
    setReading(true);
    try {
      const result = await read(text);
      if (result.status === "failed") return setProblem("failed");
      if (result.status === "rejected") return setProblem(result.reason);
      onRead(result);
    } catch (error) {
      console.warn("The listing cannot be read", error);
      setProblem("failed");
    } finally {
      setReading(false);
    }
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="listing">
          Pega el texto y, si lo tienes, el enlace
        </Label>
        <Textarea
          id="listing"
          {...invalid("listing-error", textError, "listing-hint")}
          value={text}
          onChange={(event) => {
            onText(event.target.value);
            setProblem(undefined);
          }}
          readOnly={reading}
          rows={7}
          placeholder="Alquilo depa en Lince, 2 dormitorios, 70 m², S/ 2,200 más S/ 250 de mantenimiento"
        />
        <FieldError id="listing-error" error={textError} />
        <Hint id="listing-hint">
          De alquiler o de venta. Una IA en EE. UU. lo leerá, sin teléfonos ni
          correos.
        </Hint>
      </div>
      {problem && !textError && <ErrorNotice>{problems[problem]}</ErrorNotice>}
      <div className={actionsClass}>
        <Button type="submit" disabled={!text.trim()} busy={reading}>
          {reading ? "Leyendo…" : "Continuar"}
        </Button>
        {children}
      </div>
    </form>
  );
}
