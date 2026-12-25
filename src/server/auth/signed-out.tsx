import { isClerkConfigured } from "./config";
import { SignIn } from "./sign-in-button";

export function SignedOut({ invitation }: { invitation: string }) {
  if (!isClerkConfigured()) return <p>Las cuentas aún no están disponibles.</p>;
  return (
    <>
      <p>{invitation}</p>
      <SignIn />
    </>
  );
}
