import { answerPhoto } from "@/modules/extracto-homes/answer-photo";

export async function GET(
  request: Request,
  { params }: RouteContext<"/fotos/[...path]">,
) {
  return answerPhoto(request.url, (await params).path);
}
