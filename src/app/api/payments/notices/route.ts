import { applyNotice } from "@/modules/purchases/data";
import { paymentProvider } from "@/server/payments";
import { InvalidNoticeError } from "@/server/payments/provider";

export async function POST(request: Request) {
  const provider = paymentProvider();
  if (!provider) return new Response(null, { status: 404 });
  try {
    await applyNotice(await provider.confirmNotice(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    if (!(error instanceof InvalidNoticeError)) throw error;
    console.warn("A payment notice was refused", error);
    return new Response(null, { status: 400 });
  }
}
