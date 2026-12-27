import { WaitNotice } from "@/components/notice";
import { RateNote } from "./rate-note";
import { mostExcluding } from "./result-text";
import { SaleMatchItem } from "./sale-match-item";
import type { SaleShortlistResult } from "./sale-schema";

function Homes({ result }: { result: SaleShortlistResult["result"] }) {
  switch (result.status) {
    case "no_listings":
      return <p>Aún no tenemos avisos en venta.</p>;
    case "nothing_fits":
      return (
        <WaitNotice role="status">
          <p>Ningún aviso en venta que hayamos recibido encaja.</p>
          <p>{mostExcluding(result)}</p>
        </WaitNotice>
      );
    case "ranked":
      return (
        <>
          <p>
            {result.matches.every(({ listing }) => listing.sharedBy)
              ? "Mostramos solo los avisos en venta que hemos recibido de nuestras fuentes;"
              : "Mostramos tus avisos y los que hemos recibido de nuestras fuentes;"}{" "}
            esta lista no incluye toda la oferta del mercado.
          </p>
          <ol className="space-y-2.5 md:space-y-3">
            {result.matches.map((match, position) => (
              <SaleMatchItem
                key={match.listing.id}
                number={position + 1}
                match={match}
              />
            ))}
          </ol>
        </>
      );
  }
}

export function SaleResult({ rate, result }: SaleShortlistResult) {
  return (
    <div className="space-y-3.5">
      {rate === "unavailable" && <RateNote rate={rate} />}
      <Homes result={result} />
      {rate !== "unavailable" && <RateNote rate={rate} />}
    </div>
  );
}
