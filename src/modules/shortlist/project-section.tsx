"use client";

import { useEffect, useState } from "react";
import { ErrorNotice } from "@/components/notice";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { homeGrid } from "./home-card";
import { ProjectCard } from "./project-card";
import type { ProjectList } from "./project-matches";
import type { ProjectSelection } from "./project-search";
import { RateNote } from "./rate-note";

export type SelectProjects = (
  needs: PurchaseNeeds,
) => Promise<ProjectSelection>;

const heading = "Proyectos nuevos";

export function Projects({
  selection,
  homesRate = "not_needed",
}: {
  selection: ProjectSelection;
  /** The homes above already say which rate they converted with. */
  homesRate?: ProjectList["rate"];
}) {
  if (selection.status === "off") return null;
  if (selection.status === "unavailable")
    return (
      <section aria-label={heading} className="space-y-2.5">
        <h2>{heading}</h2>
        <ErrorNotice>
          No pudimos cargarlos. Vuelve a intentarlo más tarde.
        </ErrorNotice>
      </section>
    );
  if (selection.matches.length === 0) return null;
  return (
    <section aria-label={heading} className="space-y-3.5">
      <div className="max-w-160">
        <h2>{heading}</h2>
        <p>
          Aquí el precio es el de la unidad más barata, por eso van aparte y sin
          número de orden. Impuestos y gastos notariales pueden ir aparte.
        </p>
      </div>
      <ul className={homeGrid}>
        {selection.matches.map((match) => (
          <ProjectCard key={match.project.id} match={match} />
        ))}
      </ul>
      {homesRate === "not_needed" && <RateNote rate={selection.rate} />}
    </section>
  );
}

/** Loaded on its own, so a failure here never hides the homes for sale. */
export function ProjectsHere({
  needs,
  selectProjects,
  homesRate,
}: {
  needs: PurchaseNeeds;
  selectProjects: SelectProjects;
  homesRate?: ProjectList["rate"];
}) {
  const [ask] = useState(() => selectProjects);
  const [asked] = useState(needs);
  const [selection, setSelection] = useState<ProjectSelection>();

  useEffect(() => {
    ask(asked).then(setSelection, () =>
      setSelection({ status: "unavailable" }),
    );
  }, [ask, asked]);

  return selection && <Projects selection={selection} homesRate={homesRate} />;
}
