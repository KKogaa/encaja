import { buttonClass } from "@/components/button";
import { Icon } from "@/components/icon";
import type { MapPlace } from "./map-place";

const label = "Abrir en Google Maps";

function ForWhom({ number }: { number?: number }) {
  const home = number === undefined ? "" : `, aviso ${number}`;
  return (
    <span className="sr-only">{home}. Sale de encaja, en otra pestaña</span>
  );
}

const anchor = { target: "_blank", rel: "noopener noreferrer nofollow" };

export function MapLink({ map, number }: { map: MapPlace; number?: number }) {
  return (
    <a
      {...anchor}
      href={map.url}
      className={buttonClass({
        kind: "quiet",
        size: "small",
        compact: true,
        className: "-ml-3 inline-flex w-fit text-left",
      })}
    >
      <Icon name="external" />
      <span className="leading-tight">
        <span className="whitespace-nowrap">{label}</span>
        {map.approximate && (
          <>
            {" "}
            <span className="text-sm font-normal whitespace-nowrap">
              (lugar aproximado)
            </span>
          </>
        )}
      </span>
      <ForWhom number={number} />
    </a>
  );
}

const comparedLooks = {
  dense: "-ml-1 px-1! gap-1! text-xs! md:text-sm! max-md:[&_svg]:hidden",
  roomy:
    "-ml-1.5 px-1.5! gap-1! text-sm! md:-ml-3 md:px-3! md:text-base! max-md:[&_svg]:size-4",
};

export function ComparedMapLink({
  map,
  number,
  many,
}: {
  map: MapPlace;
  number: number;
  many: boolean;
}) {
  return (
    <a
      {...anchor}
      href={map.url}
      className={buttonClass({
        kind: "quiet",
        size: "small",
        compact: true,
        className: `inline-flex w-fit text-left! font-bold justify-start! ${comparedLooks[many ? "dense" : "roomy"]}`,
      })}
    >
      <Icon name="external" />
      <span>
        <span className={many ? "max-md:sr-only" : ""}>Abrir en </span>Google
        Maps
        {map.approximate && (
          <>
            {" "}
            <span className="font-normal">
              (
              <span aria-hidden="true" className="md:hidden">
                aprox.
              </span>
              <span className="max-md:sr-only">lugar aproximado</span>)
            </span>
          </>
        )}
      </span>
      <ForWhom number={number} />
    </a>
  );
}
