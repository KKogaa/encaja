import { Card } from "@/components/card";
import { homeGrid } from "./home-card";

const places = ["first", "second", "third", "fourth"];

function Shape({ className }: { className: string }) {
  return <div className={`rounded bg-line ${className}`} />;
}

function TurningDiamond() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="busy-diamond size-4.5 shrink-0 text-primary"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M10 0 20 10 10 20 0 10Z" opacity=".35" />
      <path d="M10 0 20 10H10Z" />
    </svg>
  );
}

export function LoadingHomes() {
  return (
    <div className="space-y-6">
      <Card>
        <p role="status" className="flex items-center gap-2.5 font-bold">
          <TurningDiamond />
          Buscando los que mejor encajan…
        </p>
      </Card>
      <div aria-hidden="true" className={homeGrid}>
        {places.map((place) => (
          <div
            key={place}
            className="overflow-hidden rounded-card border-2 border-card bg-card"
          >
            <div className="h-28 bg-line md:h-35" />
            <div className="flex flex-col gap-2.5 p-4">
              <Shape className="h-6 w-[70%]" />
              <Shape className="h-7.5 w-[40%]" />
              <Shape className="h-4.5 w-[90%]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
