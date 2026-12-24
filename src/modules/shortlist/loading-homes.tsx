const places = ["first", "second", "third"];

function Shape({ className }: { className: string }) {
  return <div className={`rounded bg-line ${className}`} />;
}

export function LoadingHomes() {
  return (
    <div>
      <p role="status" className="sr-only">
        Cargando…
      </p>
      <div aria-hidden="true" className="space-y-2.5 md:space-y-3">
        {places.map((place) => (
          <div
            key={place}
            className="relative h-35 overflow-hidden rounded-card bg-card md:h-38"
          >
            <div className="absolute top-0 left-0 size-22 rounded-br-card bg-line md:size-38 md:rounded-br-none">
              <div className="size-7 rounded-br-control bg-card md:size-9.5" />
            </div>
            <div className="pl-25.5 md:flex md:justify-between md:pr-5.5 md:pl-43.5">
              <Shape className="mt-3 h-4.5 w-30 md:mt-5" />
              <Shape className="mt-4 h-6.5 w-24 md:mt-5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
