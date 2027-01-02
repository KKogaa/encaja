import { useSyncExternalStore } from "react";
import {
  browserHomesIn,
  readBrowserHomesText,
  subscribeToBrowserHomes,
} from "./storage";

export function useBrowserHomes() {
  const text = useSyncExternalStore(
    subscribeToBrowserHomes,
    readBrowserHomesText,
    () => undefined,
  );
  return text === undefined ? undefined : browserHomesIn(text);
}
