import { useId } from "react";

import { TileArt, type TileColors } from "@/components/tile";

const floor: TileColors = ["#17594a", "#cfdccb", "#7fa892"];

export function StartFloor({ className = "" }: { className?: string }) {
  const patternId = useId();
  return (
    <svg aria-hidden="true" className={className}>
      <defs>
        <pattern
          id={patternId}
          width="100"
          height="100"
          patternUnits="userSpaceOnUse"
          patternTransform="scale(.8)"
        >
          <TileArt motif="petal" colors={floor} />
          <path
            d="M0 0V100M0 0H100"
            stroke="#0d3b31"
            strokeOpacity=".35"
            strokeWidth="1.5"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}
