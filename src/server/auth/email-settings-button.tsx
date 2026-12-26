"use client";

import { useClerk } from "@clerk/nextjs";
import { TextButton } from "@/components/link";

export function VerifyEmail() {
  const { openUserProfile } = useClerk();
  return (
    <TextButton type="button" onClick={() => openUserProfile()}>
      Verificar mi correo
    </TextButton>
  );
}
