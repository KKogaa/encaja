import { esMX } from "@clerk/localizations";
import {
  ClerkProvider,
  Show,
  SignInButton,
  SignOutButton,
} from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { isClerkConfigured } from "@/server/auth/config";
import "./globals.css";

export const metadata: Metadata = {
  title: "encaja",
  description: "Encuentra el depa que encaja contigo",
};

const accountLink = <Link href="/cuenta">Mi cuenta</Link>;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-PE">
      <body className="flex min-h-dvh flex-col antialiased">
        {isClerkConfigured() ? (
          <ClerkProvider localization={esMX}>
            <SiteHeader>
              <Show when="signed-out">
                <SignInButton mode="modal">
                  <button type="button" className="underline">
                    Ingresar
                  </button>
                </SignInButton>
              </Show>
              <Show when="signed-in">
                {accountLink}
                <SignOutButton>
                  <button type="button">Salir</button>
                </SignOutButton>
              </Show>
            </SiteHeader>
            {children}
          </ClerkProvider>
        ) : (
          <>
            <SiteHeader>{accountLink}</SiteHeader>
            {children}
          </>
        )}
        <SiteFooter />
      </body>
    </html>
  );
}
