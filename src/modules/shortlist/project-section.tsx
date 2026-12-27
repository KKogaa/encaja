"use client";

import { useEffect, useState } from "react";
import { ErrorNotice } from "@/components/notice";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { ProjectCard } from "./project-card";
import type { ProjectSelection } from "./project-search";
import { RateNote } from "./rate-note";

export type SelectProjects = (
  needs: PurchaseNeeds,
) => Promise<ProjectSelection>;

const heading = "Proyectos nuevos";

export function Projects({ selection }: { selection: ProjectSelection }) {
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
    <section aria-label={heading} className="space-y-2.5 md:space-y-3">
      <div>
        <h2>{heading}</h2>
        <p>
          Aquí el precio es el de la unidad más barata, por eso van aparte y sin
          número de orden.
        </p>
      </div>
      <ul className="space-y-2.5 md:space-y-3">
        {selection.matches.map((match) => (
          <ProjectCard key={match.project.id} match={match} />
        ))}
      </ul>
      <RateNote rate={selection.rate} />
    </section>
  );
}

/** Loaded on its own, so a failure here never hides the homes for sale. */
export function ProjectsHere({
  needs,
  selectProjects,
}: {
  needs: PurchaseNeeds;
  selectProjects: SelectProjects;
}) {
  const [ask] = useState(() => selectProjects);
  const [asked] = useState(needs);
  const [selection, setSelection] = useState<ProjectSelection>();

  useEffect(() => {
    ask(asked).then(setSelection, () =>
      setSelection({ status: "unavailable" }),
    );
  }, [ask, asked]);

  return selection ? <Projects selection={selection} /> : null;
}
