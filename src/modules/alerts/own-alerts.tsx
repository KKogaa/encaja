import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { BuyCredits, notOnSale } from "@/modules/credits/buy-credits";
import { refusals } from "@/modules/credits/labels";
import { RentOnlyNotice } from "@/modules/needs/rent-only-notice";
import { isPurchase } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { NeedsMissing } from "@/modules/shortlist/needs-gate";
import { AlertSettings } from "./alert-settings";
import { Digests } from "./digests";
import { alertCost, alertSpending } from "./labels";
import { needsGap } from "./needs-gap";
import type { AlertLimit, AlertPause, OwnAlerts } from "./schema";

function Paused({
  pause,
  priceFrom,
}: {
  pause: AlertPause;
  priceFrom?: number;
}) {
  const buyable = pause === "no_credits" && priceFrom !== undefined;
  return (
    <>
      <WaitNotice role="status">
        {refusals[pause]}{" "}
        {pause === "alert_limit" && "No gastarán más, salvo que lo subas."}
        {pause === "no_credits" && priceFrom === undefined && notOnSale}
      </WaitNotice>
      {buyable && (
        <BuyCredits priceFrom={priceFrom} from="/alertas" variant="secondary" />
      )}
    </>
  );
}

function NeedsGap({ gap }: { gap: string }) {
  return (
    <WaitNotice role="status">
      {gap} <TextLink href="/necesidades">Cambiar mis necesidades</TextLink>
    </WaitNotice>
  );
}

export function OwnAlertsView({
  needs,
  alerts,
  priceFrom,
  save,
  turnOff,
}: {
  needs: StoredNeeds;
  alerts: OwnAlerts;
  priceFrom?: number;
  save: (limit: AlertLimit) => Promise<void>;
  turnOff: () => Promise<void>;
}) {
  const { limit, pause, digests } = alerts;
  const search = needs.status === "saved" ? needs.needs : undefined;
  const buys = search !== undefined && isPurchase(search);
  const gap = search && !isPurchase(search) ? needsGap(search) : undefined;
  const digestList = (limit !== undefined || digests.length > 0) && (
    <Digests key="digests" digests={digests} />
  );
  const settings = ((needs.status === "saved" && !buys) || limit) && (
    <Card key="settings" as="section" className="space-y-3">
      <p>{alertCost}</p>
      <AlertSettings
        key={limit ? "on" : "off"}
        limit={limit}
        spending={alertSpending(alerts)}
        save={save}
        turnOff={turnOff}
      />
    </Card>
  );
  const sections = limit ? [digestList, settings] : [settings, digestList];
  return (
    <>
      {buys && (
        <RentOnlyNotice
          title="Las alertas funcionan por ahora solo para alquileres."
          detail="No activamos envíos ni descontamos créditos mientras buscas comprar."
          link={{ href: "/opciones", label: "Volver a mis opciones en venta" }}
        />
      )}
      {pause && <Paused pause={pause} priceFrom={priceFrom} />}
      {needs.status !== "saved" && <NeedsMissing status={needs.status} />}
      {gap && <NeedsGap gap={gap} />}
      {digests.some(({ notLoaded }) => notLoaded > 0) && (
        <ErrorNotice>{homesNotLoaded}</ErrorNotice>
      )}
      {sections}
    </>
  );
}
