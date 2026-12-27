import { Card } from "@/components/card";
import { isClerkConfigured } from "./config";
import { SignIn } from "./sign-in-button";

export function SignedOut({ invitation }: { invitation: string }) {
  return (
    <Card className="space-y-4">
      {isClerkConfigured() ? (
        <>
          <p>{invitation}</p>
          <SignIn />
        </>
      ) : (
        <p>Las cuentas aún no están disponibles.</p>
      )}
    </Card>
  );
}
