import { esMX } from "@clerk/localizations";
import { ClerkProvider, Show } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Figtree, Gabarito } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { alertsConfig } from "@/modules/alerts/config";
import { assistantConfig } from "@/modules/assistant/config";
import { isClerkConfigured } from "@/server/auth/config";
import { SignIn } from "@/server/auth/sign-in-button";
import { SignOutFromBar, SignOutFromMenu } from "@/server/auth/sign-out-link";
import "./globals.css";

export const metadata: Metadata = {
  title: "encaja",
  description: "Encuentra el depa que encaja contigo",
  openGraph: { siteName: "encaja", locale: "es_PE", type: "website" },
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  const offers = {
    connect: assistantConfig().enabled,
    alerts: alertsConfig().enabled,
  };
  return (
    <html lang="es-PE" className={`${figtree.variable} ${gabarito.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        {isClerkConfigured() ? (
          <ClerkProvider localization={esMX} appearance={signInAppearance}>
            <Show when="signed-out">
              <SiteHeader
                state="out"
                {...offers}
                signIn={<SignIn inHeader />}
              />
            </Show>
            <Show when="signed-in">
              <SiteHeader
                state="in"
                {...offers}
                signOut={{ bar: <SignOutFromBar />, menu: <SignOutFromMenu /> }}
              />
            </Show>
            {children}
          </ClerkProvider>
        ) : (
          <>
            <SiteHeader state="off" {...offers} />
            {children}
          </>
        )}
        <SiteFooter />
      </body>
    </html>
  );
}
