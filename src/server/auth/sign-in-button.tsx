"use client";

import { SignInButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { Button } from "@/components/button";

export function SignIn({
  inHeader = false,
  label = "Ingresar",
  stretch = false,
}: {
  inHeader?: boolean;
  label?: string;
  stretch?: boolean;
}) {
  const here = usePathname();
  return (
    <SignInButton
      mode="modal"
      forceRedirectUrl={here}
      signUpForceRedirectUrl={here}
    >
      {inHeader ? (
        <button type="button">{label}</button>
      ) : (
        <Button type="button" stretch={stretch}>
          {label}
        </Button>
      )}
    </SignInButton>
  );
}
