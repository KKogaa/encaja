import Link from "next/link";
import { BuyCredits } from "@/modules/credits/buy-credits";
import { creditCount, refusals } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import type { StoredNeeds } from "@/modules/needs/storage";
import { NeedsMissing } from "@/modules/shortlist/needs-gate";
import { AlertSettings } from "./alert-settings";
import { Digests } from "./digests";
import { needsGap } from "./needs-gap";
import type { AlertLimit, AlertPause, OwnAlerts } from "./schema";

function Paused({ pause, onSale }: { pause: AlertPause; onSale: boolean }) {
  return (
    <p role="status" className="font-semibold">
      {refusals[pause]}{" "}
      {pause === "no_credits" && <BuyCredits onSale={onSale} />}
    </p>
  );
}

function NeedsGap({ gap }: { gap: string }) {
  return (
    <p role="status" className="font-semibold">
      {gap}{" "}
      <Link href="/necesidades" className="underline">
        Cambiar mis necesidades
      </Link>
    </p>
  );
}

export function OwnAlertsView({
  needs,
  alerts: { limit, pause, digests },
  onSale,
  save,
  turnOff,
}: {
  needs: StoredNeeds;
  alerts: OwnAlerts;
  onSale: boolean;
  save: (limit: AlertLimit) => Promise<void>;
  turnOff: () => Promise<void>;
}) {
  const gap = needs.status === "saved" ? needsGap(needs.needs) : undefined;
  const showsDigests = limit !== undefined || digests.length > 0;
  return (
    <>
      {needs.status !== "saved" && <NeedsMissing status={needs.status} />}
      {gap && <NeedsGap gap={gap} />}
      {pause && <Paused pause={pause} onSale={onSale} />}
      {showsDigests && <Digests digests={digests} />}
      {(needs.status === "saved" || limit) && (
        <section className="space-y-3">
          <p>
            Cada alerta cuesta {creditCount(resultPrice)} y aparece aquí. Si
            nada nuevo cumple lo obligatorio, no pagas.
          </p>
          <AlertSettings
            key={limit ? "on" : "off"}
            limit={limit}
            save={save}
            turnOff={turnOff}
          />
        </section>
      )}
    </>
  );
}
