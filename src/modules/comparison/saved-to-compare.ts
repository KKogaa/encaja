import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import { withoutPrice } from "@/modules/saved-homes/move";
import type {
  SavedHomeView,
  UndoRemoveInput,
} from "@/modules/saved-homes/schema";
import {
  browserHomesIn,
  readBrowserHomesText,
} from "@/modules/saved-homes/storage";
import type { SaleHome } from "@/modules/shortlist/sale-schema";
import type { SharedHome } from "@/modules/shortlist/schema";

export type ReadSavedToCompare = (
  needs: Needs | PurchaseNeeds,
  homes: UndoRemoveInput[],
) => Promise<SavedHomeView[]>;

export type SavedToCompare = {
  ids: string[];
  rentals: SharedHome[];
  sales: SaleHome[];
  missing: boolean;
};

export async function savedInBrowser(
  needs: Needs | PurchaseNeeds,
  read?: ReadSavedToCompare,
): Promise<SavedToCompare> {
  const stored = browserHomesIn(readBrowserHomesText());
  const homes = stored.status === "saved" ? stored.value : [];
  const none = { ids: [], rentals: [], sales: [], missing: false };
  if (!read || homes.length === 0) return none;
  try {
    const views = await read(needs, homes.map(withoutPrice));
    const live = views.flatMap((view) =>
      view.status === "live" ? [view] : [],
    );
    return {
      ids: views.map(({ id }) => id),
      rentals: live.flatMap((view) =>
        view.kind === "home" || view.kind === "room" ? [view.home] : [],
      ),
      sales: live.flatMap((view) => (view.kind === "sale" ? [view.home] : [])),
      missing: views.some(({ status }) => status === "not_loaded"),
    };
  } catch (cause) {
    console.warn("Saved homes cannot be loaded", cause);
    return { ...none, ids: homes.map(({ id }) => id), missing: true };
  }
}
