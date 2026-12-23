import "server-only";
import { z } from "zod";

const environment = z.object({
  ADJUST_STEP_SHARE: z.coerce.number().positive().lt(1).catch(0.1),
});

export function adjustConfig() {
  return { stepShare: environment.parse(process.env).ADJUST_STEP_SHARE };
}
