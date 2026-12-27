"use client";

import { useClerk } from "@clerk/nextjs";
import { Button } from "@/components/button";

export function VerifyEmail() {
  const { openUserProfile } = useClerk();
  return (
    <Button kind="quiet" type="button" onClick={() => openUserProfile()}>
      Verificar mi correo
    </Button>
  );
}
