import type { BrowserHome, MoveHomesResult, UndoRemoveInput } from "./schema";
import {
  browserHomesIn,
  readBrowserHomesText,
  removeFromBrowser,
} from "./storage";

export type MoveHomes = (homes: UndoRemoveInput[]) => Promise<MoveHomesResult>;

export type MoveOutcome = {
  status: "done" | "failed" | "unreadable";
  handledIds: string[];
  left: number;
};

export function withoutPrice({
  id,
  kind,
  district,
  savedAt,
}: BrowserHome): UndoRemoveInput {
  return { id, kind, district, savedAt };
}

export async function moveFromBrowser(move: MoveHomes): Promise<MoveOutcome> {
  const stored = browserHomesIn(readBrowserHomesText());
  if (stored.status === "unreadable")
    return { status: "unreadable", handledIds: [], left: 0 };
  const homes = stored.status === "saved" ? stored.value : [];
  if (homes.length === 0) return { status: "done", handledIds: [], left: 0 };
  try {
    const { handledIds } = await move(homes.map(withoutPrice));
    removeFromBrowser(handledIds);
    return {
      status: "done",
      handledIds,
      left: homes.length - handledIds.length,
    };
  } catch {
    console.warn("Saved homes could not be moved to the account");
    return { status: "failed", handledIds: [], left: homes.length };
  }
}
