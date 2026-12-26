import { Card } from "@/components/card";
import { TextLink } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";
import { BuyCredits, notOnSale } from "@/modules/credits/buy-credits";
import { creditCount, refusals } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { homesNotLoaded } from "@/modules/shared-listings/labels";
import { NeedsMissing } from "@/modules/shortlist/needs-gate";
import { AlertSettings } from "./alert-settings";
import { Digests } from "./digests";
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
  alerts: { limit, pause, digests },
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
  const gap = needs.status === "saved" ? needsGap(needs.needs) : undefined;
  const digestList = (limit !== undefined || digests.length > 0) && (
    <Digests key="digests" digests={digests} />
  );
  const settings = (needs.status === "saved" || limit) && (
    <Card key="settings" as="section" className="space-y-3">
      <p>
        Cada alerta cuesta {creditCount(resultPrice)} y aparece aquí. Si nada
        nuevo cumple lo obligatorio, no pagas.
      </p>
      <AlertSettings
        key={limit ? "on" : "off"}
        limit={limit}
        save={save}
        turnOff={turnOff}
      />
    </Card>
  );
  const sections = limit ? [digestList, settings] : [settings, digestList];
  return (
    <>
      {needs.status !== "saved" && <NeedsMissing status={needs.status} />}
      {gap && <NeedsGap gap={gap} />}
      {pause && <Paused pause={pause} priceFrom={priceFrom} />}
      {digests.some(({ notLoaded }) => notLoaded > 0) && (
        <ErrorNotice>{homesNotLoaded}</ErrorNotice>
      )}
      {sections}
    </>
  );
}
