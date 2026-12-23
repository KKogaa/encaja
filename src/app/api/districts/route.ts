import { listDistricts } from "@/modules/districts/data";
import type { DistrictsResponse } from "@/modules/districts/schema";

export async function GET() {
  return Response.json({
    districts: await listDistricts(),
  } satisfies DistrictsResponse);
}
