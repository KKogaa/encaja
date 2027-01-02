import type { ReactNode } from "react";
import type { District } from "@/modules/districts/schema";
import {
  moveSavedHomesAction,
  removeHomeAction,
  saveHomeAction,
} from "./actions";
import {
  BrowserSavedHomesProvider,
  SavedHomesProvider,
} from "./saved-homes-provider";

export function WithSavedHomes({
  accountIds,
  districts,
  children,
}: {
  accountIds: string[] | undefined;
  districts: District[];
  children: ReactNode;
}) {
  if (!accountIds)
    return (
      <BrowserSavedHomesProvider districts={districts}>
        {children}
      </BrowserSavedHomesProvider>
    );
  return (
    <SavedHomesProvider
      initialIds={accountIds}
      save={saveHomeAction}
      remove={removeHomeAction}
      move={moveSavedHomesAction}
    >
      {children}
    </SavedHomesProvider>
  );
}
