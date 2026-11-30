import "server-only";
import { createECDH } from "node:crypto";
import webpush from "web-push";
import {
  isValidVapidPrivateKey,
  isValidVapidPublicKey,
  normalizeVapidSubject,
} from "@/lib/notifications/vapid";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * "ok"; "gone" (aparelho removeu a inscrição: 404/410, apagar do banco);
 * "rejected" (o serviço de push recusou as chaves VAPID: 401/403);
 * "error" (qualquer outra falha, detalhes no log do servidor).
 */
export type PushResult =
  | { status: "ok" }
  | { status: "gone" }
  | { status: "rejected"; statusCode: number }
  | { status: "error"; message: string };

/** As duas chaves formam um par? A pública tem de ser a que sai da privada (gerados juntos). */
export function vapidPairMatches(publicKey: string, privateKey: string): boolean {
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
    return ecdh.getPublicKey().equals(Buffer.from(publicKey, "base64url"));
  } catch {
    return false;
  }
}

/**
 * Configurado = assunto presente, chave pública e privada com o formato certo e formando um par.
 * Presença não basta: com chave errada o envio falha em silêncio, e o cron responderia 200.
 */
export function isPushConfigured() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  return Boolean(
    process.env.VAPID_SUBJECT &&
      isValidVapidPublicKey(publicKey) &&
      isValidVapidPrivateKey(privateKey) &&
      vapidPairMatches(publicKey as string, privateKey as string),
  );
}

let configured = false;

function configure(): boolean {
  if (configured) return true;
  if (!isPushConfigured()) return false;

  try {
    webpush.setVapidDetails(
      normalizeVapidSubject(process.env.VAPID_SUBJECT!),
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    configured = true;
    return true;
  } catch (error) {
    console.error("[push] chaves VAPID inválidas:", errorText(error));
    return false;
  }
}

/**
 * Monta a requisição de envio (cabeçalhos e corpo cifrado) sem enviar nada. É a mesma que o
 * sendPush manda; fica separada para os testes conferirem a assinatura VAPID e a criptografia.
 */
export function buildPushRequest(subscription: StoredSubscription, payload: PushPayload) {
  if (!configure()) throw new Error("VAPID não configurado ou inválido");
  return webpush.generateRequestDetails(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    JSON.stringify(payload),
    { TTL: 60 * 60 },
  );
}

export async function sendPush(
  subscription: StoredSubscription,
  payload: PushPayload,
): Promise<PushResult> {
  if (!configure()) {
    return { status: "error", message: "VAPID não configurado ou inválido" };
  }

  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
      { TTL: 60 * 60 },
    );
    return { status: "ok" };
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 404 || statusCode === 410) return { status: "gone" };

    const body = (error as { body?: string }).body;
    console.error(
      `[push] envio para ${endpointHost(subscription.endpoint)} falhou:`,
      statusCode ?? "sem status",
      body ?? errorText(error),
    );

    if (statusCode === 401 || statusCode === 403) return { status: "rejected", statusCode };
    return { status: "error", message: errorText(error) };
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function endpointHost(endpoint: string) {
  try {
    return new URL(endpoint).host;
  } catch {
    return "endpoint inválido";
  }
}
