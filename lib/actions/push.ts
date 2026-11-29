"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isPushConfigured, sendPush } from "@/lib/push";

/**
 * Em produção o Next não entrega ao navegador a mensagem de um erro lançado numa Server Action.
 * Por isso estas ações devolvem o motivo como valor, e o componente mostra ao usuário.
 */
export type PushActionResult = { ok: true } | { ok: false; error: string };

const subscriptionSchema = z.object({
  endpoint: z.url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(256),
  }),
});

const SESSION_EXPIRED = "Sua sessão expirou. Saia da conta e entre de novo.";
const NOT_CONFIGURED =
  "O servidor não tem chaves VAPID válidas e formando par. Confira NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT na Vercel (Production) e faça o redeploy.";
const REJECTED =
  "O serviço de push recusou o envio: as chaves VAPID do site e do servidor não conferem. Confira NEXT_PUBLIC_VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY na Vercel, faça o redeploy e ative os lembretes de novo.";

/** Traduz um erro do banco em uma causa que dá para resolver. */
function describeDbError(error: { code?: string; message: string }): string {
  if (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /push_subscriptions.*(schema cache|does not exist)/i.test(error.message)
  ) {
    return "A tabela de notificações não existe no Supabase. Rode a migration 0003 no SQL Editor.";
  }
  if (error.code === "42501") {
    return "O Supabase recusou salvar este aparelho (permissão de RLS em push_subscriptions).";
  }
  return "Não foi possível salvar este aparelho. Tente de novo.";
}

export async function savePushSubscription(
  subscription: unknown,
  userAgent?: string,
): Promise<PushActionResult> {
  const session = await requireUser().catch(() => null);
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { supabase, user } = session;

  const parsed = subscriptionSchema.safeParse(subscription);
  if (!parsed.success) {
    return { ok: false, error: "Esta assinatura do navegador não é válida. Tente ativar de novo." };
  }
  const data = parsed.data;

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint: data.endpoint,
      p256dh: data.keys.p256dh,
      auth: data.keys.auth,
      user_agent: userAgent?.slice(0, 300) ?? null,
    },
    { onConflict: "endpoint" },
  );

  if (error) {
    console.error("[push] salvar assinatura:", error.code, error.message);
    return { ok: false, error: describeDbError(error) };
  }
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await requireUser();

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint);

  if (error) throw new Error(error.message);
}

/** Envia uma notificação de teste para os dispositivos do próprio usuário. */
export async function sendTestPush(): Promise<{ sent: number; error?: string }> {
  const session = await requireUser().catch(() => null);
  if (!session) return { sent: 0, error: SESSION_EXPIRED };
  const { supabase } = session;

  if (!isPushConfigured()) return { sent: 0, error: NOT_CONFIGURED };

  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth");

  if (error) {
    console.error("[push] listar assinaturas:", error.code, error.message);
    return { sent: 0, error: describeDbError(error) };
  }
  if (!subs || subs.length === 0) {
    return { sent: 0, error: "Nenhum aparelho inscrito nesta conta. Toque em Ativar lembretes." };
  }

  let sent = 0;
  let gone = 0;
  let rejected = false;
  for (const sub of subs) {
    const result = await sendPush(sub, {
      title: "Routine",
      body: "Tudo certo! Seus lembretes estão funcionando.",
      url: "/today",
      tag: "routine-test",
    });
    if (result.status === "ok") sent += 1;
    if (result.status === "rejected") rejected = true;
    if (result.status === "gone") {
      gone += 1;
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    }
  }

  if (sent > 0) return { sent };
  if (rejected) return { sent: 0, error: REJECTED };
  if (gone > 0) {
    return {
      sent: 0,
      error: "A inscrição deste aparelho expirou. Desative e ative os lembretes de novo.",
    };
  }
  return {
    sent: 0,
    error: "Não foi possível enviar agora. Veja os logs da Vercel (procure por [push]).",
  };
}
