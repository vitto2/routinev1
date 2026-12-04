import "server-only";
import type { PluggyCredentials } from "@/lib/bank/pluggy";

/** Credenciais do Pluggy vindas da Vercel (ou do .env.local). Nunca chegam ao navegador. */
export function readPluggyCredentials(): PluggyCredentials | null {
  const clientId = process.env.PLUGGY_CLIENT_ID?.trim();
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}
