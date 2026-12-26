const places = ["first", "second", "third"];

function Shape({ className }: { className: string }) {
  return <div className={`rounded bg-line ${className}`} />;
}

export function LoadingHomes() {
  return (
    <div className="@container">
      <p role="status" className="sr-only">
        Cargando…
      </p>
      <div aria-hidden="true" className="space-y-2.5 @min-[46rem]:space-y-3">
        {places.map((place) => (
          <div
            key={place}
            className="relative h-35 overflow-hidden rounded-card bg-card @min-[46rem]:h-38"
          >
            <div className="absolute top-0 left-0 size-22 rounded-br-card bg-line @min-[46rem]:size-38 @min-[46rem]:rounded-br-none">
              <div className="size-7 rounded-br-control bg-card @min-[46rem]:size-9.5" />
            </div>
            <div className="pl-25.5 @min-[46rem]:flex @min-[46rem]:justify-between @min-[46rem]:pr-5.5 @min-[46rem]:pl-43.5">
              <Shape className="mt-3 h-4.5 w-30 @min-[46rem]:mt-5" />
              <Shape className="mt-4 h-6.5 w-24 @min-[46rem]:mt-5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
