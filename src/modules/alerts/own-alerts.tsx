import { ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { BuyCredits, notOnSale } from "@/modules/credits/buy-credits";
import { refusals } from "@/modules/credits/labels";
import { isPurchase } from "@/modules/needs/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { NeedsMissing } from "@/modules/shortlist/needs-gate";
import { AlertSettings } from "./alert-settings";
import { Digests } from "./digests";
import {
  alertCost,
  alertSpending,
  buyingAlerts,
  salesNotLoaded,
} from "./labels";
import { needsGap } from "./needs-gap";
import type { AlertLimit, AlertPause, OwnAlerts } from "./schema";

function Paused({
  pause,
  priceFrom,
  needsSaved,
}: {
  pause: AlertPause;
  priceFrom?: number;
  needsSaved: boolean;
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
        <BuyCredits
          priceFrom={priceFrom}
          from="/alertas"
          variant={needsSaved ? "primary" : "secondary"}
        />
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
  const { limit, pause, digests, salesUnavailable } = alerts;
  const search = needs.status === "saved" ? needs.needs : undefined;
  const buys = search !== undefined && isPurchase(search);
  const gap = search && needsGap(search);
  const unread = digests.filter(({ notLoaded }) => notLoaded > 0);
  const salesMissing =
    salesUnavailable &&
    (buys || unread.some(({ operation }) => operation === "buy"));
  const offeringSales = buys && !limit;
  const digestList = (limit !== undefined || digests.length > 0) && (
    <Digests key="digests" digests={digests} />
  );
  const settings = (needs.status === "saved" || limit) && (
    <Card key="settings" as="section" className="space-y-3">
      {offeringSales && <p>{buyingAlerts}</p>}
      <p>{alertCost}</p>
      <AlertSettings
        key={limit ? "on" : "off"}
        limit={limit}
        spending={alertSpending(alerts)}
        save={save}
        turnOff={turnOff}
      />
      {offeringSales && (
        <ButtonLink href="/necesidades" kind="quiet">
          Cambiar lo que busco
        </ButtonLink>
      )}
    </Card>
  );
  const sections = limit ? [digestList, settings] : [settings, digestList];
  return (
    <>
      {pause && (
        <Paused
          pause={pause}
          priceFrom={priceFrom}
          needsSaved={needs.status === "saved"}
        />
      )}
      {needs.status !== "saved" && <NeedsMissing status={needs.status} />}
      {gap && <NeedsGap gap={gap} />}
      {salesMissing && <ErrorNotice>{salesNotLoaded}</ErrorNotice>}
      {unread.some(({ operation }) => operation === "rent") && (
        <ErrorNotice>{homesNotLoaded}</ErrorNotice>
      )}
      {sections}
    </>
  );
}
