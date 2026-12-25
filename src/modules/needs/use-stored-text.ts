import { useSyncExternalStore } from "react";
import { readStoredText } from "./storage";

const subscribeToNothing = () => () => {};

export function useStoredText() {
  return useSyncExternalStore(
    subscribeToNothing,
    readStoredText,
    () => undefined,
  );
}
