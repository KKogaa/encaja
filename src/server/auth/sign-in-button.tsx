"use client";

import { SignInButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { Button } from "@/components/button";

export function SignIn({ inHeader = false }: { inHeader?: boolean }) {
  const here = usePathname();
  return (
    <SignInButton
      mode="modal"
      forceRedirectUrl={here}
      signUpForceRedirectUrl={here}
    >
      {inHeader ? (
        <button type="button">Ingresar</button>
      ) : (
        <Button type="button">Ingresar</Button>
      )}
    </SignInButton>
  );
}
