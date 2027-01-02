import type { ReactNode } from "react";
import type { TileLaid } from "@/components/tile";
import type {
  ProjectFacts,
  ProjectStage,
} from "@/modules/extracto-homes/projects-schema";
import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { SourceLink } from "@/modules/listings/listing-facts";
import { SaveButton, SaveOutcomeNote } from "@/modules/saved-homes/save-button";
import { projectSummary } from "@/modules/saved-homes/schema";
import {
  Amount,
  Claims,
  HomeCard,
  HomeDetails,
  homeTitleClass,
  KindLabel,
  notCalculatedClass,
  SharedBy,
  ToConfirm,
} from "./home-card";
import { PhotoGrid } from "./photo-gallery";
import { galleryOf, type Gallery } from "./photo-viewer";
import { seenDay } from "./match-item";
import {
  formatRange,
  questionText,
  type ProjectMatch,
} from "./project-matches";
import { formatArea } from "./rank-sales";

const stageLooks: Record<ProjectStage, { label: string; laid: TileLaid }> = {
  planning: { label: "En planos", laid: "none" },
  construction: { label: "En construcción", laid: "half" },
  ready: { label: "Entrega inmediata", laid: "all" },
};

function PriceFrom({ match }: { match: ProjectMatch }) {
  const published = match.project.facts.priceFrom;
  const shown = match.priceFrom ?? published;
  const converted =
    match.priceFrom !== null &&
    published?.currency !== match.priceFrom.currency;
  return (
    <dl className="shrink-0 text-sm">
      <div>
        <dt className="text-muted">Precio</dt>
        {shown ? (
          <dd>
            <Amount from="desde" money={shown} />
          </dd>
        ) : (
          <dd className={notCalculatedClass}>{notStated}</dd>
        )}
      </div>
      {converted && published && (
        <div className="flex flex-wrap gap-x-1">
          <dt className="text-muted">Precio del aviso</dt>
          <dd className="font-semibold">desde {formatMoney(published)}</dd>
        </div>
      )}
    </dl>
  );
}

function bedroomCount(count: number): string {
  return count === 0 ? "Monoambiente" : String(count);
}

function ProjectRanges({ facts }: { facts: ProjectFacts }) {
  const { stage, areaM2, bedrooms } = facts;
  const rows = [
    ["Etapa", stage && stageLooks[stage].label],
    ["Área", areaM2 && `${formatRange(areaM2, formatArea)} m²`],
    ["Dormitorios", bedrooms && formatRange(bedrooms, bedroomCount)],
  ] as const;
  return (
    <dl className="grid grid-cols-[1.35fr_1.1fr_1fr] border-y border-line">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="border-l border-line py-2 pl-2.5 first:border-l-0 first:pl-0"
        >
          <dt className="text-sm text-muted">{label}</dt>
          <dd
            className={`text-[0.9375rem] leading-[1.3] ${value ? "font-semibold" : "text-muted italic"}`}
          >
            {value || notStated}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function detailsLabel(photos: number, questions: number): string {
  const inside = [
    photos > 0 && (photos === 1 ? "foto" : `${photos} fotos`),
    questions > 0 &&
      `${questions} ${questions === 1 ? "pregunta" : "preguntas"} a la inmobiliaria`,
  ].filter((part) => part !== false);
  if (inside.length === 0) return "Ver detalles";
  return inside.length === 1
    ? `Ver detalles y ${inside[0]}`
    : `Ver detalles, ${inside.join(" y ")}`;
}

type Foot = { note?: ReactNode; action?: ReactNode; after?: ReactNode };

function Details({
  match,
  title,
  gallery,
  foot,
}: {
  match: ProjectMatch;
  title: string;
  gallery?: Gallery;
  foot?: Foot;
}) {
  const { id, url, facts } = match.project;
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
    <HomeDetails
      label={detailsLabel(gallery?.addresses.length ?? 0, questions.length)}
      action={
        foot ? (
          foot.action
        ) : (
          <SaveButton id={id} title={title} home={projectSummary(facts)} />
        )
      }
      after={foot ? foot.after : <SaveOutcomeNote id={id} />}
    >
      {gallery && <PhotoGrid gallery={gallery} />}
      <div className="flex flex-col gap-4 border-t border-line pt-3.5">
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
    </HomeDetails>
  );
}

export function ProjectCard({
  match,
  foot,
}: {
  match: ProjectMatch;
  foot?: Foot;
}) {
  const { project, unconfirmed, fit } = match;
  const { district, stage } = project.facts;
  const title = district ?? "Distrito no indicado";
  const Title = foot ? "h2" : "h3";
  const gallery =
    project.photos &&
    galleryOf(project.photos, {
      id: project.id,
      district: title,
      home: `proyecto, ${title}`,
      url: project.url,
      ...(!foot && { save: projectSummary(project.facts) }),
    });
  return (
    <HomeCard
      id={project.id}
      gallery={gallery}
      laid={stage ? stageLooks[stage].laid : "all"}
      heading={
        <>
          <KindLabel className="bg-foreground text-card">Proyecto</KindLabel>
          <Title tabIndex={-1} className={homeTitleClass}>
            {title}
          </Title>
          <SharedBy
            name={project.sharedBy}
            seenOn={unconfirmed ? seenDay(project.lastSeenAt) : undefined}
          />
        </>
      }
      price={<PriceFrom match={match} />}
    >
      {foot?.note}
      <ProjectRanges facts={project.facts} />
      {fit && <ToConfirm>{fit}</ToConfirm>}
      <Details
        match={match}
        title={`proyecto, ${title}`}
        gallery={gallery}
        foot={foot}
      />
    </HomeCard>
  );
}
