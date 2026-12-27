import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { WaitNotice } from "@/components/notice";
import { formatMoney, notStated } from "./fact-rows";
import type { Question } from "./reading";
import type { Money } from "./schema";

const questions: Record<Question["reason"], string> = {
  both: "Este aviso ofrece venta y alquiler. ¿Cuál guardas?",
  unclear: "El texto no dice qué es este precio. ¿Cuál es?",
};

function Choice({
  name,
  price,
  detail,
  onChoose,
}: {
  name: string;
  price: Money | null;
  detail: string;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChoose}
      className="flex min-h-24 cursor-pointer flex-col gap-0.5 rounded-control border-[1.5px] border-primary bg-card p-3 text-left text-foreground"
    >
      <span className="font-bold text-primary">{name}</span>
      <span className="font-display text-xl leading-tight font-bold">
        {price ? formatMoney(price) : notStated}
      </span>
      <span className="text-sm font-normal text-muted">{detail}</span>
    </button>
  );
}

export function PasteQuestion({
  question: { reason, rental, sale },
  text,
  onSale,
  onRental,
  onChangeText,
}: {
  question: Question;
  text: string;
  onSale: () => void;
  onRental: () => void;
  onChangeText: () => void;
}) {
  return (
    <section aria-label="Datos del aviso" className="space-y-4">
      <WaitNotice role="status">
        <p>{questions[reason]}</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5 md:max-w-140">
          <Choice
            name="Venta"
            price={sale.facts.salePrice}
            detail="precio total"
            onChoose={onSale}
          />
          <Choice
            name="Alquiler"
            price={rental.facts.rent}
            detail="al mes"
            onChoose={onRental}
          />
        </div>
      </WaitNotice>
      {reason === "unclear" && (
        <Hint>
          Si no lo sabes, pregúntale a quien publica. Sin ese dato no lo
          guardamos.
        </Hint>
      )}
      <Card className="space-y-1 py-3">
        <p className="wrap-anywhere whitespace-pre-line">“{text.trim()}”</p>
        <Button type="button" kind="quiet" onClick={onChangeText}>
          Cambiar el texto
        </Button>
      </Card>
    </section>
  );
}
