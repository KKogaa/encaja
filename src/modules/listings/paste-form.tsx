"use client";

import { Button } from "@/components/button";
import { FieldError, Hint, Label, Textarea, invalid } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import { useState, type FormEvent } from "react";
import type { PastedReading, Rejection } from "./reading";
import type { Listing } from "./schema";

export type Reader = {
  read: (text: string) => Promise<PastedReading>;
  maxTextLength: number;
};

const problems: Record<Rejection | "failed" | "too_long", string> = {
  link_only: "No abrimos enlaces. Agrega el texto del aviso.",
  sale: "No se guardó: es un aviso de venta, no de alquiler.",
  not_a_rental: "No se guardó: no parece un aviso de alquiler de vivienda.",
  no_facts: "No se guardó: falta el precio, el distrito u otro dato.",
  too_long: "Es muy largo. Pega solo el texto del aviso.",
  failed: "No pudimos leerlo. Inténtalo de nuevo.",
};

export function PasteForm({
  reader: { read, maxTextLength },
  text,
  onText,
  onRead,
}: {
  reader: Reader;
  text: string;
  onText: (text: string) => void;
  onRead: (listing: Listing) => void;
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
      if (result.status === "read") return onRead(result.listing);
      setProblem(result.status === "failed" ? "failed" : result.reason);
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
          Una IA en EE. UU. lo leerá, sin teléfonos ni correos.
        </Hint>
      </div>
      {problem && !textError && <ErrorNotice>{problems[problem]}</ErrorNotice>}
      <Button type="submit" disabled={reading || !text.trim()}>
        {reading ? "Leyendo…" : "Continuar"}
      </Button>
    </form>
  );
}
