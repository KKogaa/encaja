import { Button, ButtonLink } from "@/components/button";
import type { District } from "@/modules/districts/schema";
import type { SearchNeeds } from "@/modules/needs/schema";
import { creditsPath } from "@/modules/purchases/schema";
import { Bubble, EncajaMessage } from "./bubble";
import type { ChatCredits } from "./contract";
import { firstListCost, lacksCredit, showOptionsLabel } from "./cost";
import { SavedNeedsCard } from "./understood";

export function Greeting({ again }: { again: boolean }) {
  return (
    <EncajaMessage>
      <Bubble>
        {again
          ? "Hola de nuevo."
          : "Hola. ¿Buscas alquilar o comprar? Cuéntanos distrito, presupuesto y lo que no puede faltar."}
      </Bubble>
    </EncajaMessage>
  );
}

export function EmptyOpening({
  districts,
  credits,
}: {
  districts: District[];
  credits?: ChatCredits;
}) {
  return (
    <div className="flex flex-col gap-2.5 md:gap-3">
      <Greeting again={false} />
      <Bubble>
        Te mostramos los avisos que mejor encajan y por qué.
        {districts.length > 0 &&
          " Cubrimos los distritos de Lima Metropolitana."}
      </Bubble>
      {credits && <Bubble>{firstListCost(credits)}</Bubble>}
      {credits && lacksCredit(credits) && credits.priceFrom !== undefined && (
        <ButtonLink
          href={creditsPath()}
          kind="secondary"
          compact
          className="self-start"
        >
          Comprar créditos
        </ButtonLink>
      )}
    </div>
  );
}

export function NeedsOpening({
  needs,
  toSave,
  districts,
  credits,
  onOpenHomes,
  compact = false,
}: {
  needs: SearchNeeds;
  toSave: boolean;
  districts: District[];
  credits?: ChatCredits;
  onOpenHomes: () => void;
  compact?: boolean;
}) {
  const action = toSave ? (
    <ButtonLink href="/necesidades" kind="primary" icon="arrow-right">
      Ver mis opciones
    </ButtonLink>
  ) : (
    <Button
      type="button"
      kind="primary"
      icon="arrow-right"
      onClick={onOpenHomes}
    >
      {showOptionsLabel(credits)}
    </Button>
  );

  if (compact) return action;

  return (
    <EncajaMessage>
      <Bubble>Hola de nuevo. Esto es lo que buscas:</Bubble>
      <div className="w-full max-w-[520px]">
        <SavedNeedsCard
          needs={needs}
          districts={districts}
          editHref="/necesidades"
        />
      </div>
      <Bubble>¿Vemos tus opciones?</Bubble>
      {action}
    </EncajaMessage>
  );
}
