import { useId, type ReactNode } from "react";

export type Motif = "petal" | "rings" | "diamond" | "star" | "cross";

/** Ground, figure and accent: a, b and c in docs/design-system.md. */
export type TileColors = readonly [a: string, b: string, c: string];

const green = "#17594a";
const cream = "#f3efe0";
const mustard = "#e2a82e";
const brick = "#a8412c";
const blue = "#3b6787";
const black = "#1d2b27";

export const colourways = [
  [green, cream, mustard],
  [cream, blue, black],
  [mustard, cream, green],
  [brick, cream, mustard],
  [blue, cream, mustard],
  [black, cream, brick],
] as const satisfies readonly TileColors[];

type Role = 0 | 1 | 2;
type PathShape = { fill: Role; d: string; opacity?: number };
type Shape = PathShape | { fill: Role; r: number };
type Drawing = {
  quarters: readonly PathShape[];
  center: readonly Shape[];
  centerBelow?: boolean;
};

const [a, b, c] = [0, 1, 2] as const;

const drawings: Record<Motif, Drawing> = {
  petal: {
    quarters: [
      { fill: b, d: "M50 50Q50 8 8 8Q8 50 50 50" },
      { fill: c, d: "M50 0L62 12L50 24L38 12Z" },
    ],
    center: [{ fill: c, r: 9 }],
  },
  rings: {
    quarters: [
      { fill: b, d: "M0 0H50A50 50 0 0 1 0 50Z" },
      { fill: a, d: "M0 0H36A36 36 0 0 1 0 36Z" },
      { fill: c, d: "M0 0H22A22 22 0 0 1 0 22Z" },
    ],
    center: [{ fill: c, d: "M50 34L66 50L50 66L34 50Z" }],
  },
  diamond: {
    quarters: [{ fill: c, d: "M0 0H18L0 18Z" }],
    center: [
      { fill: b, d: "M50 0L100 50L50 100L0 50Z" },
      { fill: c, d: "M50 22L78 50L50 78L22 50Z" },
      { fill: b, d: "M50 36L64 50L50 64L36 50Z" },
    ],
    centerBelow: true,
  },
  star: {
    quarters: [
      { fill: c, d: "M0 0H30A30 30 0 0 1 0 30Z" },
      { fill: b, d: "M50 50L38 26L50 4L62 26Z" },
      { fill: b, d: "M50 50L62 26L82 18L74 38Z", opacity: 0.72 },
    ],
    center: [],
  },
  cross: {
    quarters: [
      { fill: c, d: "M0 0H34A34 34 0 0 1 0 34Z" },
      { fill: a, d: "M0 0H20A20 20 0 0 1 0 20Z" },
      { fill: b, d: "M50 0Q78 25 50 50Q22 25 50 0" },
      { fill: a, d: "M50 14Q60 27 50 40Q40 27 50 14" },
    ],
    center: [{ fill: c, r: 7 }],
  },
};

const motifs = Object.keys(drawings) as Motif[];

function Quarter({
  turn,
  shapes,
  colors,
}: {
  turn: number;
  shapes: readonly PathShape[];
  colors: TileColors;
}) {
  return (
    <g transform={`rotate(${turn} 50 50)`}>
      {shapes.map(({ fill, d, opacity }) => (
        <path
          key={d}
          d={d}
          fill={colors[fill]}
          stroke={colors[fill]}
          strokeWidth=".8"
          opacity={opacity}
        />
      ))}
    </g>
  );
}

function Center({
  shapes,
  colors,
}: {
  shapes: readonly Shape[];
  colors: TileColors;
}) {
  return shapes.map((shape) =>
    "r" in shape ? (
      <circle key="dot" cx="50" cy="50" r={shape.r} fill={colors[shape.fill]} />
    ) : (
      <path key={shape.d} d={shape.d} fill={colors[shape.fill]} />
    ),
  );
}

/** One 100 by 100 tile, to place inside an <svg>. */
export function TileArt({
  motif,
  colors,
}: {
  motif: Motif;
  colors: TileColors;
}) {
  const { quarters, center, centerBelow } = drawings[motif];
  const middle = <Center shapes={center} colors={colors} />;
  return (
    <>
      <rect x="-.4" y="-.4" width="100.8" height="100.8" fill={colors[a]} />
      {centerBelow && middle}
      {[0, 90, 180, 270].map((turn) => (
        <Quarter key={turn} turn={turn} shapes={quarters} colors={colors} />
      ))}
      {!centerBelow && middle}
    </>
  );
}

function hash(id: string): number {
  return Array.from(id).reduce(
    (value, char) => Math.imul(value ^ char.codePointAt(0)!, 0x01000193) >>> 0,
    0x811c9dc5,
  );
}

/** The same motif still to be laid: its lines on a bare cream floor. */
function Unlaid({ motif }: { motif: Motif }) {
  const { quarters, center } = drawings[motif];
  return (
    <>
      <rect width="100" height="100" fill={cream} />
      <g fill="none" stroke={green} strokeWidth="2.4">
        {[0, 90, 180, 270].map((turn) => (
          <g key={turn} transform={`rotate(${turn} 50 50)`}>
            {quarters.map(({ d }) => (
              <path key={d} d={d} />
            ))}
          </g>
        ))}
        {center.map((shape) =>
          "r" in shape ? (
            <circle key="dot" cx="50" cy="50" r={shape.r} />
          ) : (
            <path key={shape.d} d={shape.d} />
          ),
        )}
      </g>
    </>
  );
}

const grids = { "1x1": [1, 1], "2x2": [2, 2], "4x2": [4, 2] } as const;

const laidCells = {
  all: () => true,
  half: (column: number, row: number) => (column + row) % 2 === 1,
  none: () => false,
};

export type TileLaid = keyof typeof laidCells;

type Look = { motif: Motif; colors: TileColors };

function lookOf(id: string): Look {
  const value = hash(id);
  return {
    motif: motifs[value % motifs.length]!,
    colors: colourways[Math.floor(value / motifs.length) % colourways.length]!,
  };
}

function Cells({
  motif,
  colors,
  columns,
  rows,
  laid = "all",
}: Look & { columns: number; rows: number; laid?: TileLaid }) {
  return Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return (
      <g key={index} transform={`translate(${column * 100} ${row * 100})`}>
        {laidCells[laid](column, row) ? (
          <TileArt motif={motif} colors={colors} />
        ) : (
          <Unlaid motif={motif} />
        )}
      </g>
    );
  });
}

function Frame({
  width,
  height,
  className,
  children,
}: {
  width: number;
  height: number;
  className: string;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={`block ${className}`}
    >
      {children}
    </svg>
  );
}

export function Tile({
  id,
  grid = "2x2",
  laid = "all",
  className = "",
}: {
  id: string;
  grid?: keyof typeof grids;
  laid?: TileLaid;
  className?: string;
}) {
  const [columns, rows] = grids[grid];
  return (
    <Frame width={columns * 100} height={rows * 100} className={className}>
      <Cells {...lookOf(id)} columns={columns} rows={rows} laid={laid} />
    </Frame>
  );
}

const longestRow = 2000;

export function TileRows({
  id,
  laid = "all",
  className = "",
}: {
  id: string;
  laid?: TileLaid;
  className?: string;
}) {
  const patternId = useId();
  return (
    <Frame width={longestRow} height={200} className={className}>
      <defs>
        <pattern
          id={patternId}
          width="200"
          height="200"
          patternUnits="userSpaceOnUse"
        >
          <Cells {...lookOf(id)} columns={2} rows={2} laid={laid} />
        </pattern>
      </defs>
      <rect width={longestRow} height="200" fill={`url(#${patternId})`} />
    </Frame>
  );
}

const placeLooks = {
  opciones: { motif: "petal", colors: colourways[3] },
  alertas: { motif: "rings", colors: colourways[0] },
  avisos: { motif: "star", colors: colourways[4] },
  comparar: { motif: "diamond", colors: colourways[2] },
} satisfies Record<string, Look>;

export function PlaceTile({
  place,
  className = "",
}: {
  place: keyof typeof placeLooks;
  className?: string;
}) {
  return (
    <Frame width={200} height={200} className={className}>
      <Cells {...placeLooks[place]} columns={2} rows={2} />
    </Frame>
  );
}
