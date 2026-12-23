import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { isClerkConfigured } from "@/server/auth/config";
import "./globals.css";

export const metadata: Metadata = {
  title: "encaja",
  description: "Encuentra el depa que encaja contigo",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-PE">
      <body className="flex min-h-dvh flex-col antialiased">
        {isClerkConfigured() ? (
          <ClerkProvider>{children}</ClerkProvider>
        ) : (
          children
        )}
        <SiteFooter />
      </body>
    </html>
  );
}
