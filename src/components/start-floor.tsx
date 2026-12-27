import { useId } from "react";
import { TileArt, type TileColors } from "@/components/tile";

const floor: TileColors = ["#17594a", "#cfdccb", "#7fa892"];
const loose: TileColors = ["#e2a82e", "#f3efe0", "#a8412c"];
const joint = { stroke: "#0d3b31", strokeOpacity: 0.35, strokeWidth: 1.5 };

const lifted = { transform: "translate(12.8 -17.6) rotate(9)" };

export function StartFloor({
  still = false,
  className = "",
}: {
  still?: boolean;
  className?: string;
}) {
  const patternId = useId();
  const originClass = still
    ? ""
    : "translate-x-[5rem] translate-y-[4.125rem] md:translate-x-[15rem] md:translate-y-[5.25rem] md:group-has-[[data-conversation]]:translate-y-[3.125rem]";
  const looseProps = still
    ? lifted
    : {
        className:
          "loose-tile md:group-has-[[data-conversation]]:animate-none! md:group-has-[[data-conversation]]:transform-none!",
      };
  const shadowProps = still
    ? { opacity: 0.45 }
    : {
        className:
          "loose-shadow md:group-has-[[data-conversation]]:animate-none! md:group-has-[[data-conversation]]:opacity-0!",
      };
  return (
    <svg aria-hidden="true" className={className}>
      <svg x="50%" y={still ? 40 : 0} overflow="visible">
        <defs>
          <pattern
            id={patternId}
            x="-40"
            y="-40"
            width="80"
            height="80"
            patternUnits="userSpaceOnUse"
          >
            <g transform="scale(.8)">
              <TileArt motif="petal" colors={floor} />
              <path d="M0 0V100M0 0H100" {...joint} />
            </g>
          </pattern>
        </defs>
        <g className={originClass}>
          <rect
            x="-2000"
            y="-2000"
            width="4000"
            height="4000"
            fill={`url(#${patternId})`}
          />
          <rect
            data-gap
            x="-40"
            y="-40"
            width="80"
            height="80"
            fill="#0b2b24"
          />
          <g data-loose-tile {...looseProps}>
            <g transform="scale(.8) translate(-50 -50)">
              <rect
                x="-3"
                y="4"
                width="108"
                height="106"
                fill="#0b2b24"
                {...shadowProps}
              />
              <TileArt motif="petal" colors={loose} />
              <path d="M0 0H100V100H0Z" fill="none" {...joint} />
            </g>
          </g>
        </g>
      </svg>
    </svg>
  );
}
