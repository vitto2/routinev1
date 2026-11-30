import { createHmac, timingSafeEqual } from "node:crypto";

const MIN_SECRET_LENGTH = 32;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Segredo que assina os links do atalho. `null` se a variável faltar ou for curta demais. */
export function atalhoSecret(): string | null {
  const secret = process.env.ATALHO_SEGREDO?.trim() ?? "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function signature(userId: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`pendentes:${userId}`).digest();
}

/** Link pessoal: "<id do usuário>.<assinatura>". Sem o segredo não dá para fabricar outro. */
export function makeAtalhoToken(userId: string, secret: string): string {
  return `${userId}.${signature(userId, secret).toString("base64url")}`;
}

/** O id do usuário, se o token estiver íntegro; senão, null. */
export function readAtalhoToken(token: string, secret: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;

  const userId = token.slice(0, dot);
  if (!UUID.test(userId)) return null;

  const given = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = signature(userId, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return userId;
}
