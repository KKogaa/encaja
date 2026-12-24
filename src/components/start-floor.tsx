import { useId } from "react";

import { TileArt, type TileColors } from "@/components/tile";

const floor: TileColors = ["#17594a", "#cfdccb", "#7fa892"];
const loose: TileColors = ["#e2a82e", "#f3efe0", "#a8412c"];
const edges = Array.from({ length: 9 }, (_, index) => index * 100);
const joints = edges.map((at) => `M${at} 0V800M0 ${at}H800`).join("");

export function StartFloor({ className = "" }: { className?: string }) {
  const tileId = useId();
  return (
    <svg
      viewBox="0 0 800 800"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <g id={tileId}>
          <TileArt motif="petal" colors={floor} />
        </g>
      </defs>
      {Array.from({ length: 64 }, (_, index) => (
        <use
          key={index}
          href={`#${tileId}`}
          x={(index % 8) * 100}
          y={Math.floor(index / 8) * 100}
        />
      ))}
      <path d={joints} stroke="#0d3b31" strokeOpacity=".35" strokeWidth="1.5" />
      <rect x="300" y="200" width="100" height="100" fill="#0b2b24" />
      <g transform="translate(316 178) rotate(9 50 50)">
        <rect
          x="-3"
          y="4"
          width="108"
          height="106"
          fill="#0b2b24"
          opacity=".45"
        />
        <TileArt motif="petal" colors={loose} />
      </g>
    </svg>
  );
}
