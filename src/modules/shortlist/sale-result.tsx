import { Card } from "@/components/card";
import { WaitNotice } from "@/components/notice";
import { homeGrid } from "./home-card";
import { RateNote } from "./rate-note";
import { mostExcluding } from "./result-text";
import { SaleMatchItem } from "./sale-match-item";
import type { SaleShortlistResult } from "./sale-schema";

export function saleSources(
  result: SaleShortlistResult["result"],
): string | undefined {
  if (result.status !== "ranked") return undefined;
  const shown = result.matches.every(({ listing }) => listing.sharedBy)
    ? "Mostramos solo los avisos en venta que hemos recibido de nuestras fuentes;"
    : "Mostramos tus avisos y los que hemos recibido de nuestras fuentes;";
  return `${shown} esta lista no incluye toda la oferta del mercado.`;
}

function Homes({ result }: { result: SaleShortlistResult["result"] }) {
  switch (result.status) {
    case "no_listings":
      return (
        <Card>
          <p>Aún no tenemos avisos en venta.</p>
        </Card>
      );
    case "nothing_fits":
      return (
        <WaitNotice role="status">
          <p>Ningún aviso en venta que hayamos recibido encaja.</p>
          <p>{mostExcluding(result)}</p>
        </WaitNotice>
      );
    case "ranked":
      return (
        <ol className={homeGrid}>
          {result.matches.map((match, position) => (
            <SaleMatchItem
              key={match.listing.id}
              number={position + 1}
              match={match}
            />
          ))}
        </ol>
      );
  }
}

export function SaleResult({
  rate,
  result,
  sourcesInBand = false,
}: SaleShortlistResult & { sourcesInBand?: boolean }) {
  const sources = sourcesInBand ? undefined : saleSources(result);
  return (
    <div className="space-y-3.5">
      {rate === "unavailable" && <RateNote rate={rate} />}
      {sources && <p>{sources}</p>}
      <Homes result={result} />
      {rate !== "unavailable" && <RateNote rate={rate} />}
    </div>
  );
}
