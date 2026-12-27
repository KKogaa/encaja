import { esMX } from "@clerk/localizations";
import { ClerkProvider, Show, SignOutButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Figtree, Gabarito } from "next/font/google";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { assistantConfig } from "@/modules/assistant/config";
import { isClerkConfigured } from "@/server/auth/config";
import { SignIn } from "@/server/auth/sign-in-button";
import "./globals.css";

export const metadata: Metadata = {
  title: "encaja",
  description: "Encuentra el depa que encaja contigo",
};

const figtree = Figtree({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-figtree",
});

const gabarito = Gabarito({
  subsets: ["latin"],
  weight: "700",
  variable: "--font-gabarito",
});

const signInAppearance = {
  variables: {
    colorPrimary: "var(--page-primary)",
    colorPrimaryForeground: "var(--page-on-primary)",
    colorDanger: "var(--page-danger)",
    colorForeground: "var(--page-foreground)",
    colorNeutral: "var(--page-foreground)",
    colorMutedForeground: "var(--page-muted)",
    colorBackground: "var(--page-card)",
    colorInput: "var(--page-card)",
    colorBorder: "var(--page-muted)",
    colorRing: "var(--page-focus)",
    fontFamily: "var(--font-figtree)",
    borderRadius: "0.75rem",
    fontSize: { xs: "0.875rem", sm: "0.875rem", md: "1rem" },
  },
};

const accountLink = <Link href="/cuenta">Mi cuenta</Link>;

export default function RootLayout({ children }: LayoutProps<"/">) {
  const connect = assistantConfig().enabled;
  return (
    <html lang="es-PE" className={`${figtree.variable} ${gabarito.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        {isClerkConfigured() ? (
          <ClerkProvider localization={esMX} appearance={signInAppearance}>
            <SiteHeader connect={connect}>
              <Show when="signed-out">
                <SignIn inHeader />
              </Show>
              <Show when="signed-in">
                {accountLink}
                <SignOutButton>
                  <button
                    type="button"
                    className={connect ? "max-md:hidden!" : undefined}
                  >
                    Salir
                  </button>
                </SignOutButton>
              </Show>
            </SiteHeader>
            {children}
          </ClerkProvider>
        ) : (
          <>
            <SiteHeader connect={connect}>{accountLink}</SiteHeader>
            {children}
          </>
        )}
        <SiteFooter />
      </body>
    </html>
  );
}
