import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { isClerkConfigured } from "@/server/auth/config";

export default isClerkConfigured()
  ? clerkMiddleware()
  : () => NextResponse.next();

export const config = {
  // Missing files render the root layout, which reads the session, so they are matched too.
  matcher: [
    "/((?!_next/static|_next/image|fotos/|icon\\.svg$|favicon\\.ico$|apple-icon\\.png$|opengraph-image\\.jpg$|api/mcp$|\\.well-known/oauth-protected-resource/api/mcp$).*)",
    "/__clerk/:path*",
  ],
};
