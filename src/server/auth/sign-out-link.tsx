"use client";

import { SignOutButton } from "@clerk/nextjs";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { menuRowClass } from "@/components/phone-menu";

export function SignOutFromBar() {
  return (
    <SignOutButton>
      <Button type="button" kind="band" size="small" compact icon="door">
        Salir
      </Button>
    </SignOutButton>
  );
}

export function SignOutFromMenu() {
  return (
    <SignOutButton>
      <button type="button" className={menuRowClass}>
        <Icon name="door" />
        Salir
      </button>
    </SignOutButton>
  );
}
