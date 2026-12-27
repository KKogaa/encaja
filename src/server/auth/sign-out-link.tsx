"use client";

import { SignOutButton } from "@clerk/nextjs";
import { TextButton } from "@/components/link";

export function SignOutLink({ className }: { className?: string }) {
  return (
    <SignOutButton>
      <TextButton type="button" className={className}>
        Salir
      </TextButton>
    </SignOutButton>
  );
}
