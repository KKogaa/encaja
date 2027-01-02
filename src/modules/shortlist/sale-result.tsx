import { Card } from "@/components/card";
import { WaitNotice } from "@/components/notice";
import { HomeList } from "./home-list";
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

function Homes({
  result,
  paid,
}: {
  result: SaleShortlistResult["result"];
  paid?: boolean;
}) {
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
        <HomeList
          paid={paid}
          ids={result.matches.map(({ listing }) => listing.id)}
          cards={result.matches.map((match, position) => (
            <SaleMatchItem
              key={match.listing.id}
              number={position + 1}
              match={match}
            />
          ))}
        />
      );
  }
}

export function SaleResult({
  rate,
  result,
  sourcesInBand = false,
  paid,
}: SaleShortlistResult & { sourcesInBand?: boolean; paid?: boolean }) {
  const sources = sourcesInBand ? undefined : saleSources(result);
  return (
    <div className="space-y-3.5">
      {rate === "unavailable" && <RateNote rate={rate} />}
      {sources && <p>{sources}</p>}
      <Homes result={result} paid={paid} />
      {rate !== "unavailable" && <RateNote rate={rate} />}
    </div>
  );
}
