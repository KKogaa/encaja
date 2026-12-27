import type { AskedKind, Needs } from "./schema";

export function withKind(needs: Needs, kind: AskedKind): Needs {
  switch (kind) {
    case "whole_home":
      return { ...needs, homeKind: undefined };
    case "room":
      return { ...needs, homeKind: kind, bedrooms: undefined };
    case "either":
      return { ...needs, homeKind: kind };
  }
}
