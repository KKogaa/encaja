import { answerChat } from "@/modules/chat/answer-chat";

export const maxDuration = 60;

export async function POST(request: Request) {
  return answerChat(request);
}
