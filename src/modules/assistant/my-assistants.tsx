"use client";

import { Button, ButtonLink } from "@/components/button";
import { Card } from "@/components/card";
import { ErrorNotice } from "@/components/notice";
import { useState } from "react";
import { formatDay } from "@/modules/purchases/labels";
import type { ConnectedAssistant } from "./assistants";
import { dailySpendingText } from "./cost-text";
import { DailyLimitForm } from "./daily-limit";
import type { DailyLimit } from "./schema";

type ActionKind = "disconnect" | "allow";
type ActionMap = Record<string, ActionKind>;

function withoutId(map: ActionMap, id: string): ActionMap {
  const next = { ...map };
  delete next[id];
  return next;
}

function clientHost(clientId: string): string {
  if (!URL.canParse(clientId)) return clientId;
  return new URL(clientId).hostname || clientId;
}

function lastUsedText(lastUsedAt: Date): string {
  const day = formatDay(lastUsedAt);
  return day === formatDay(new Date())
    ? "Último uso: hoy"
    : `Último uso: ${day}`;
}

function failureText(action: ActionKind, name: string): string {
  if (action === "disconnect")
    return `No se pudo desconectar. ${name} sigue conectado. Inténtalo de nuevo.`;
  return `No se pudo permitir de nuevo a ${name}. Inténtalo de nuevo.`;
}

function actionLabel(connected: boolean, isPending: boolean): string {
  if (connected) return isPending ? "Desconectando…" : "Desconectar";
  return isPending ? "Permitiendo…" : "Permitir de nuevo";
}

function AssistantRow({
  assistant,
  isPending,
  failedAction,
  onToggle,
}: {
  assistant: ConnectedAssistant;
  isPending: boolean;
  failedAction?: ActionKind;
  onToggle: (assistant: ConnectedAssistant, action: ActionKind) => void;
}) {
  const host = clientHost(assistant.clientId);
  const title = assistant.name ?? host;
  const showHost =
    assistant.name !== undefined &&
    host.toLowerCase() !== assistant.name.toLowerCase();
  const action: ActionKind = assistant.connected ? "disconnect" : "allow";
  const label = actionLabel(assistant.connected, isPending);

  return (
    <li className="space-y-2 py-2">
      {failedAction && (
        <ErrorNotice>{failureText(failedAction, title)}</ErrorNotice>
      )}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-bold [overflow-wrap:anywhere]">
            {title}
            {showHost && (
              <>
                <span className="text-sm font-normal text-muted">
                  {"\u00a0·"}
                </span>{" "}
                <span className="inline-block max-w-full text-sm font-normal text-muted [overflow-wrap:anywhere]">
                  {host}
                </span>
              </>
            )}
          </p>
          <p className="text-sm text-muted">
            {assistant.connected
              ? lastUsedText(assistant.lastUsedAt)
              : "Desconectado. Ya no puede usar encaja."}
          </p>
        </div>
        <Button
          kind="quiet"
          compact
          type="button"
          aria-label={`${label}: ${title}`}
          disabled={isPending}
          onClick={() => onToggle(assistant, action)}
          className="-ml-3"
        >
          {label}
        </Button>
      </div>
    </li>
  );
}

export function MyAssistants({
  assistants,
  dailyLimit,
  listsPerCredit,
  disconnect,
  allow,
  saveDailyLimit,
}: {
  assistants: ConnectedAssistant[];
  dailyLimit: DailyLimit;
  listsPerCredit: number;
  disconnect: (id: string) => Promise<void>;
  allow: (id: string) => Promise<void>;
  saveDailyLimit: (limit: DailyLimit) => Promise<void>;
}) {
  const [connectedById, setConnectedById] = useState<Record<string, boolean>>(
    {},
  );
  const [pendingById, setPendingById] = useState<ActionMap>({});
  const [failedById, setFailedById] = useState<ActionMap>({});
  const items = assistants.map((item) => ({
    ...item,
    connected: connectedById[item.id] ?? item.connected,
  }));
  const multiple = items.length >= 2;

  async function toggle(assistant: ConnectedAssistant, action: ActionKind) {
    setPendingById((current) => ({ ...current, [assistant.id]: action }));
    setFailedById((current) => withoutId(current, assistant.id));
    try {
      if (action === "disconnect") await disconnect(assistant.id);
      else await allow(assistant.id);
      setConnectedById((current) => ({
        ...current,
        [assistant.id]: action === "allow",
      }));
    } catch (error) {
      console.warn("The assistant's access cannot be changed", error);
      setFailedById((current) => ({ ...current, [assistant.id]: action }));
    } finally {
      setPendingById((current) => withoutId(current, assistant.id));
    }
  }

  return (
    <Card as="section" className="space-y-3">
      <h2>Tus asistentes de IA</h2>
      {items.length === 0 ? (
        <>
          <p>Todavía no conectas ninguno.</p>
          <ButtonLink href="/conectar" kind="secondary">
            Agregar a Claude o ChatGPT
          </ButtonLink>
        </>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {items.map((assistant) => (
              <AssistantRow
                key={assistant.id}
                assistant={assistant}
                isPending={assistant.id in pendingById}
                failedAction={failedById[assistant.id]}
                onToggle={toggle}
              />
            ))}
          </ul>
        </>
      )}
      <DailyLimitForm
        limit={dailyLimit}
        label={
          multiple ? "Pueden gastar al día, entre todos" : "Puede gastar al día"
        }
        spending={dailySpendingText(listsPerCredit, dailyLimit, multiple)}
        save={saveDailyLimit}
      />
      {items.length > 0 && (
        <ButtonLink href="/conectar" kind="quiet" icon="plus">
          Agregar otro asistente
        </ButtonLink>
      )}
    </Card>
  );
}
