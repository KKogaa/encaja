import { ErrorNotice } from "@/components/notice";

export function UnreadableNotice({
  canSignIn = false,
}: {
  canSignIn?: boolean;
}) {
  return (
    <ErrorNotice>
      No pudimos leer los guardados de este navegador. No los hemos borrado.
      {canSignIn && " Ingresa para guardar avisos en tu cuenta."}
    </ErrorNotice>
  );
}
