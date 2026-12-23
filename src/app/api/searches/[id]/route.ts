import { findSearch } from "@/modules/needs/data";
import { optionalUser } from "@/server/auth";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/searches/[id]">,
) {
  const user = await optionalUser();
  if (!user) return new Response(null, { status: 401 });
  const search = await findSearch((await params).id, user.id);
  if (!search) return new Response(null, { status: 404 });
  return Response.json({ search });
}
