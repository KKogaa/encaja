"use client";

import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { TextButton } from "@/components/link";
import { ErrorNotice, WaitNotice } from "@/components/notice";

import { useState } from "react";
import { formatDay } from "@/modules/purchases/labels";
import { CopyRow } from "./copy-row";
import { beforeConnectingText, dailySpendingText } from "./cost-text";
import { DailyLimitForm } from "./daily-limit";
import type { Connection, DailyLimit, NewToken } from "./schema";

function NewConnection({ token }: { token: string }) {
  return (
    <div role="status">
      <WaitNotice>
        Copia esto en tu asistente. La clave no se volverá a mostrar.
      </WaitNotice>
      <div className="divide-y divide-line">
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
  dailyLimit,
  listsPerCredit,
  connect,
  disconnect,
  saveDailyLimit,
}: {
  connection: Connection;
  dailyLimit: DailyLimit;
  listsPerCredit: number;
  connect: () => Promise<NewToken>;
  disconnect: () => Promise<void>;
  saveDailyLimit: (limit: DailyLimit) => Promise<void>;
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

  const failure = failed && (
    <ErrorNotice>No se pudo. Inténtalo de nuevo.</ErrorNotice>
  );

  async function end() {
    await disconnect();
    return undefined;
  }

  return (
    <Card as="section" className="space-y-3">
      <h2>Tu asistente de IA</h2>
      {active ? (
        <>
          {created && <NewConnection token={created.token} />}
          <p>Conectado hasta el {formatDay(active.expiresAt)}.</p>
          <DailyLimitForm
            limit={dailyLimit}
            spending={dailySpendingText(listsPerCredit, dailyLimit)}
            save={saveDailyLimit}
          />
          {failure}
          <TextButton
            type="button"
            onClick={() => change(end)}
            disabled={working}
          >
            {working ? "Desconectando…" : "Desconectar"}
          </TextButton>
        </>
      ) : (
        <>
          {connection.status === "expired" && <p>La conexión venció.</p>}
          <p>{beforeConnectingText(listsPerCredit, dailyLimit)}</p>
          {failure}
          <Button
            type="button"
            kind="secondary"
            onClick={() => change(connect)}
            disabled={working}
          >
            {working ? "Conectando…" : "Conectar mi asistente"}
          </Button>
        </>
      )}
    </Card>
  );
}
