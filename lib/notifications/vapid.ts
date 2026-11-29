/**
 * O web-push aceita "mailto:" ou "https:" como assunto (VAPID_SUBJECT). Quem preenche só o
 * e-mail faz todo envio falhar, então o prefixo "mailto:" é acrescentado quando falta.
 */
export function normalizeVapidSubject(raw: string): string {
  const value = raw.trim();
  if (/^(mailto|https):/i.test(value)) return value;
  return value.includes("@") ? `mailto:${value}` : value;
}

/**
 * Chave pública VAPID: ponto P-256 sem compressão, em base64url, são 65 bytes = 87 caracteres,
 * sempre começando com "B". Uma chave do Supabase (sb_publishable_...) não passa.
 */
export function isValidVapidPublicKey(value: string | undefined): boolean {
  return typeof value === "string" && /^B[A-Za-z0-9_-]{86}$/.test(value);
}

/** Chave privada VAPID: 32 bytes = 43 caracteres em base64url. Uma chave do Supabase (sb_secret_...) não passa. */
export function isValidVapidPrivateKey(value: string | undefined): boolean {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
