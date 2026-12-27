import type { TileLaid } from "@/components/tile";
import { disclosureClass } from "@/components/link";
import { waitClass } from "@/components/notice";
import type { ProjectStage } from "@/modules/extracto-homes/projects-schema";
import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { SourceLink } from "@/modules/listings/listing-facts";
import { Claims, HomeTile, seenDay, SharedBy } from "./match-item";
import {
  formatRange,
  questionText,
  type ProjectMatch,
} from "./project-matches";
import { formatArea } from "./rank-sales";

const missingClass = "text-muted italic";

const stageLooks: Record<ProjectStage, { label: string; laid: TileLaid }> = {
  planning: { label: "En planos", laid: "none" },
  construction: { label: "En construcción", laid: "half" },
  ready: { label: "Entrega inmediata", laid: "all" },
};

function PriceFrom({ match }: { match: ProjectMatch }) {
  const published = match.project.facts.priceFrom;
  const shown = match.priceFrom
    ? { ...match.priceFrom, amount: Math.round(match.priceFrom.amount) }
    : published;
  const converted =
    match.priceFrom !== null &&
    published?.currency !== match.priceFrom.currency;
  return (
    <div className="mt-1 mb-1.5 -ml-21.5 @min-[46rem]:mt-0 @min-[46rem]:mb-2 @min-[46rem]:ml-0 @min-[46rem]:text-right">
      <dl>
        <div>
          <dt className="text-sm text-muted">Precio</dt>
          {shown ? (
            <dd className="font-display text-[1.75rem] leading-[1.05] font-bold @min-[46rem]:text-[2.375rem]">
              <span className="text-base">desde</span> {formatMoney(shown)}
            </dd>
          ) : (
            <dd className={`text-[1.3125rem] ${missingClass}`}>{notStated}</dd>
          )}
        </div>
        {converted && published && (
          <div className="flex justify-between gap-3 text-[0.9375rem] @min-[46rem]:justify-end">
            <dt className="text-muted">Precio del aviso</dt>
            <dd className="font-semibold">desde {formatMoney(published)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function bedroomCount(count: number): string {
  return count === 0 ? "Monoambiente" : String(count);
}

function Ranges({ match }: { match: ProjectMatch }) {
  const { stage, areaM2, bedrooms } = match.project.facts;
  const rows = [
    ["Etapa", stage && stageLooks[stage].label],
    ["Área", areaM2 && `${formatRange(areaM2, formatArea)} m²`],
    ["Dormitorios", bedrooms && formatRange(bedrooms, bedroomCount)],
  ] as const;
  return (
    <dl className="mt-0.5 mb-2.5 grid grid-cols-[1.35fr_1.1fr_1fr] border-y border-line @min-[46rem]:max-w-136 @min-[46rem]:grid-cols-3">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="border-l border-line py-2 pl-2.5 first:border-l-0 first:pl-0"
        >
          <dt className="text-sm text-muted">{label}</dt>
          <dd
            className={`text-[0.9375rem] leading-[1.3] ${value ? "font-semibold" : missingClass}`}
          >
            {value || notStated}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function detailsLabel(questions: number): string {
  if (questions === 0) return "Ver detalles";
  return questions === 1
    ? "Ver detalles y 1 pregunta a la inmobiliaria"
    : `Ver detalles y ${questions} preguntas a la inmobiliaria`;
}

function Details({ match }: { match: ProjectMatch }) {
  const { url } = match.project;
  const questions = match.questions.map((question) => {
    const { label, text } = questionText(question);
    return {
      key: question.key,
      text: (
        <>
          <strong>{label}</strong> {text}
        </>
      ),
    };
  });
  const known = match.known.map((text) => ({ key: text, text }));
  return (
    <details data-why>
      <summary className={disclosureClass}>
        {detailsLabel(questions.length)}
      </summary>
      <div className="space-y-2.5 pb-2 @min-[46rem]:space-y-3.5">
        <Claims
          kind="unknown"
          title="Preguntas para la inmobiliaria"
          claims={questions}
        />
        <Claims kind="reason" title="Lo que sabemos" claims={known} />
        {url && (
          <div>
            <SourceLink url={url} tight />
          </div>
        )}
      </div>
    </details>
  );
}

export function ProjectCard({ match }: { match: ProjectMatch }) {
  const { project, unconfirmed, fit } = match;
  const { district, stage } = project.facts;
  return (
    <li className="@container group">
      <div className="relative overflow-hidden rounded-card bg-card @min-[46rem]:min-h-38 @min-[46rem]:pb-2 @min-[46rem]:pl-38">
        <HomeTile
          id={project.id}
          laid={stage ? stageLooks[stage].laid : "all"}
        />
        <div className="min-h-22 pt-2 pr-4 pl-25.5 @min-[46rem]:grid @min-[46rem]:min-h-0 @min-[46rem]:grid-cols-[minmax(0,1fr)_18.5rem] @min-[46rem]:gap-x-4 @min-[46rem]:pt-4 @min-[46rem]:pr-5.5 @min-[46rem]:pl-5.5">
          <div className="min-h-20 @min-[46rem]:min-h-0">
            <p className="w-fit rounded-control bg-foreground px-2 text-sm font-bold text-card">
              Proyecto
            </p>
            <h3 className="text-[1.3125rem] leading-[1.1] @min-[46rem]:text-[1.625rem]">
              {district ?? "Distrito no indicado"}
            </h3>
            <SharedBy
              name={project.sharedBy}
              seenOn={unconfirmed ? seenDay(project.lastSeenAt) : undefined}
            />
          </div>
          <PriceFrom match={match} />
        </div>
        <div className="px-4 @min-[46rem]:pr-4 @min-[46rem]:pl-5.5">
          <Ranges match={match} />
          <p className={`${waitClass} my-1.5 @min-[46rem]:w-fit`}>{fit}</p>
          <Details match={match} />
        </div>
      </div>
    </li>
  );
}
