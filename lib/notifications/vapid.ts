/**
 * O web-push aceita "mailto:" ou "https:" como assunto (VAPID_SUBJECT). Quem preenche só o
 * e-mail faz todo envio falhar, então o prefixo "mailto:" é acrescentado quando falta.
 */
export function normalizeVapidSubject(raw: string): string {
  const value = raw.trim();
  if (/^(mailto|https):/i.test(value)) return value;
  return value.includes("@") ? `mailto:${value}` : value;
}
