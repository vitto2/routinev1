import "server-only";
import webpush from "web-push";
import { normalizeVapidSubject } from "@/lib/notifications/vapid";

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

export function isPushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT,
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
