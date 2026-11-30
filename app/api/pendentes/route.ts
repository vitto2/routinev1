import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { atalhoSecret, readAtalhoToken } from "@/lib/notifications/atalho";
import { pendingNotificationText } from "@/lib/notifications/pendentes";

export const dynamic = "force-dynamic";

const PLAIN = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };

/**
 * Texto das pendências para o atalho do iPhone. Sem um link válido, não devolve dado nenhum.
 * Corpo vazio = nada pendente: o atalho não mostra notificação nesse caso.
 */
export async function GET(request: NextRequest) {
  const secret = atalhoSecret();
  if (!secret) {
    return new Response("Atalho indisponível no servidor.", { status: 503, headers: PLAIN });
  }

  const userId = readAtalhoToken(request.nextUrl.searchParams.get("token") ?? "", secret);
  if (!userId) {
    return new Response("Link inválido.", { status: 401, headers: PLAIN });
  }

  try {
    const text = await pendingNotificationText(createAdminClient(), userId, new Date());
    return new Response(text, { status: 200, headers: PLAIN });
  } catch (error) {
    console.error("[pendentes] falha ao montar o texto:", error);
    return new Response("Erro ao montar as pendências.", { status: 500, headers: PLAIN });
  }
}
