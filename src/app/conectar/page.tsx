import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ButtonAnchor } from "@/components/button";
import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { Icon } from "@/components/icon";
import { TextLink } from "@/components/link";
import { WaitNotice } from "@/components/notice";
import { Page, PageTitle } from "@/components/page";
import { assistantConfig } from "@/modules/assistant/config";
import { CopyRow } from "@/modules/assistant/copy-row";
import { getDailyLimit } from "@/modules/assistant/spending";
import { creditsConfig } from "@/modules/credits/config";
import { creditCount, listCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Usar desde Claude o ChatGPT · encaja",
};

function chatgptSteps(connectorName: string): string[] {
  return [
    "Copia la dirección.",
    "En chatgpt.com, entra a Plugins y toca el botón +.",
    `Elige agregar un servidor MCP propio. Nombre: ${connectorName}. Acceso: OAuth. Pega la dirección.`,
    "Acepta el aviso de ChatGPT, crea el plugin e instálalo.",
    "Ingresa a encaja y permite el acceso.",
    `En un chat nuevo, escribe @${connectorName}.`,
  ];
}

function claudeUrl({
  address,
  connectorName,
  claudeConnectorsUrl,
}: ReturnType<typeof assistantConfig>): string {
  const query = new URLSearchParams({
    modal: "add-custom-connector",
    connectorName,
    connectorUrl: address,
  });
  return `${claudeConnectorsUrl}?${query}`;
}

function priceText(lists: number): string {
  const price = creditCount(resultPrice);
  return lists === 1
    ? `Desde tu asistente, una lista nueva cuesta ${price}.`
    : `Desde tu asistente, ${price} paga ${listCount(lists)} nuevas.`;
}

function limitText(limit: number): string {
  return limit < resultPrice
    ? `Tu límite es ${limit}: no puede gastar créditos.`
    : `Puede gastar hasta ${creditCount(limit)} al día.`;
}

async function Price() {
  const user = await optionalUser();
  const limit = user
    ? await getDailyLimit(user.id)
    : assistantConfig().initialDailyLimit;
  return (
    <Card as="section" className="space-y-1.5">
      <h2>Cuánto cuesta</h2>
      <p>Conectar es gratis. {priceText(creditsConfig().assistantLists)}</p>
      <p>Ver una lista ya pagada es gratis. Si nada encaja, no pagas.</p>
      {user ? (
        <p>
          {limitText(limit)} <TextLink href="/cuenta">Cambiar límite</TextLink>
        </p>
      ) : (
        <>
          <p>
            Al empezar, puede gastar hasta {creditCount(limit)} al día. Lo
            cambias en Mi cuenta.
          </p>
          <p>
            Necesitas una cuenta de encaja: ingresas cuando tu asistente te lo
            pida.
          </p>
        </>
      )}
    </Card>
  );
}

export default async function ConnectPage() {
  await connection();
  const assistant = assistantConfig();
  if (!assistant.enabled) notFound();

  return (
    <Page
      overlap
      title={<PageTitle>Usa encaja desde Claude o ChatGPT</PageTitle>}
    >
      <div className="space-y-3">
        <Price />
        <div className="grid gap-3 md:grid-cols-2 md:items-start">
          <Card as="section" className="space-y-3">
            <h2>Claude</h2>
            <p>
              Claude se abre con encaja ya puesto. Lo agregas, ingresas a encaja
              y permites el acceso.
            </p>
            <ButtonAnchor href={claudeUrl(assistant)} stretch>
              Agregar a Claude
              <Icon name="external" />
            </ButtonAnchor>
            <Hint>
              En un plan Team o Enterprise, primero lo agrega quien administra
              el espacio.
            </Hint>
          </Card>
          <Card as="section" className="space-y-3">
            <h2>ChatGPT</h2>
            <WaitNotice className="md:hidden">
              Hazlo desde una computadora, en chatgpt.com. En la app del celular
              no se puede.
            </WaitNotice>
            <CopyRow label="Dirección" value={assistant.address} />
            <ButtonAnchor
              href={assistant.chatgptPluginsUrl}
              kind="secondary"
              target="_blank"
              rel="noopener noreferrer"
              stretch
            >
              Abrir ChatGPT
              <Icon name="external" />
            </ButtonAnchor>
            <details className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                Ver los pasos
                <span className="group-open:rotate-180">
                  <Icon name="chevron-down" />
                </span>
              </summary>
              <ol className="list-decimal space-y-2.5 pl-6 marker:font-bold">
                {chatgptSteps(assistant.connectorName).map((step) => (
                  <li key={step} className="pl-1">
                    {step}
                  </li>
                ))}
              </ol>
            </details>
            <Hint>
              Depende de tu plan de ChatGPT. En un espacio de trabajo, puede que
              deba agregarlo quien lo administra.
            </Hint>
          </Card>
        </div>
      </div>
    </Page>
  );
}
