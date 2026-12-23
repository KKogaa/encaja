"use client";

import { useState } from "react";
import { formatDay } from "@/modules/purchases/labels";
import type { Connection, NewToken } from "./schema";

const copyLabels = {
  idle: "Copiar",
  copied: "Copiado",
  failed: "Cópialo a mano",
};

function CopyRow({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<keyof typeof copyLabels>("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch (error) {
      console.warn("The browser does not allow copying", error);
      setState("failed");
    }
  }

  return (
    <div className="space-y-1 py-3">
      <div className="flex justify-between gap-4">
        <span>{label}</span>
        <button
          type="button"
          aria-label={`${copyLabels[state]}: ${label}`}
          onClick={copy}
          className="underline"
        >
          {copyLabels[state]}
        </button>
      </div>
      <code className="block text-sm break-all">{value}</code>
    </div>
  );
}

function NewConnection({ token }: { token: string }) {
  return (
    <div role="status">
      <p>Copia esto en tu asistente. La clave no se volverá a mostrar.</p>
      <div className="divide-y divide-current/15">
        <CopyRow
          label="Dirección (MCP)"
          value={new URL("/api/mcp", window.location.origin).href}
        />
        <CopyRow label="Clave (Bearer)" value={token} />
      </div>
    </div>
  );
}

export function ConnectAssistant({
  connection,
  connect,
  disconnect,
}: {
  connection: Connection;
  connect: () => Promise<NewToken>;
  disconnect: () => Promise<void>;
}) {
  const [created, setCreated] = useState<NewToken>();
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = connection.status === "active" ? connection : created;

  async function change(next: () => Promise<NewToken | undefined>) {
    setWorking(true);
    setFailed(false);
    try {
      setCreated(await next());
    } catch (error) {
      console.warn("The assistant's access cannot be changed", error);
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  async function end() {
    await disconnect();
    return undefined;
  }

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Tu asistente de IA</h2>
      {active ? (
        <>
          {created && <NewConnection token={created.token} />}
          <p>Conectado hasta el {formatDay(active.expiresAt)}.</p>
          <button
            type="button"
            onClick={() => change(end)}
            disabled={working}
            className="underline disabled:opacity-60"
          >
            Desconectar
          </button>
        </>
      ) : (
        <>
          <p>
            {connection.status === "expired"
              ? "La conexión venció."
              : "Podrá ver tus opciones, sin gastar créditos."}
          </p>
          <button
            type="button"
            onClick={() => change(connect)}
            disabled={working}
            className="w-full rounded border border-current/30 px-4 py-3 font-semibold disabled:opacity-60"
          >
            Conectar mi asistente
          </button>
        </>
      )}
      {failed && <p role="alert">No se pudo. Inténtalo de nuevo.</p>}
    </section>
  );
}
