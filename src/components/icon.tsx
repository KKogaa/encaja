const paths = {
  person:
    "M3 17.5c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5M13.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  door: "M8 3H3.5v14H8M7.5 10H17M13.5 6.5 17 10l-3.5 3.5",
  menu: "M3 5.5h14M3 10h14M3 14.5h14",
  close: "m5 5 10 10M15 5 5 15",
  search: "M14 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12.6 12.6 17 17",
  list: "M7 5h10M7 10h10M7 15h10M3 5h.5M3 10h.5M3 15h.5",
  pencil: "M3 17l1-4L13.5 3.5l3 3L7 16zM11.5 5.5l3 3",
  bell: "M4.500 14.5V9a5.5 5.5 0 0 1 11 0v5.5M3 14.5h14M8.5 17h3",
  plus: "M10 4v12M4 10h12",
  compare: "M3.5 3.5h5v13h-5zM11.5 3.5h5v13h-5z",
  plug: "M7 3v4M13 3v4M5 7h10v2a5 5 0 0 1-10 0zM10 14v3",
  restart: "M16 10a6 6 0 1 1-2-4.5M14.5 2.5v3.5H11",
  "chevron-down": "m5 7.5 5 5 5-5",
  "arrow-right": "M3.5 10h13M11 4.5l5.500 5.500-5.500 5.500",
  "arrow-up": "M10 16.500v-13M4.500 9 10 3.500 15.500 9",
  external: "M11 3.5h5.5V9M16.5 3.5 9 11M14 11.5v5H3.5V6h5",
  trash: "M3.5 5.5h13M8 5.5V3h4v2.5M5 5.5l.8 11.5h8.4L15 5.5M8.5 9v5M11.5 9v5",
  copy: "M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7",
  check: "m4 10.5 4 4 8-9",
  bookmark: "M5 3.5h10v13l-5-3.5-5 3.5z",
};

export type IconName = keyof typeof paths;

export function Icon({
  name,
  filled = false,
}: {
  name: IconName;
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5 shrink-0"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
    >
      <path d={paths[name]} />
    </svg>
  );
}
