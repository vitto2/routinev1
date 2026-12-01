/**
 * Datas por extenso em português para a interface. Usam UTC ao meio-dia para que a data local
 * "AAAA-MM-DD" nunca mude de dia por causa do fuso do aparelho.
 */

const atNoonUTC = (dateISO: string) => new Date(`${dateISO}T12:00:00Z`);

/** "Terça-feira, 1 de dezembro". Só a primeira letra vai para maiúscula, como em português. */
export function formatLongDate(dateISO: string): string {
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(atNoonUTC(dateISO));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "20 de setembro" */
export function formatDayMonth(dateISO: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(atNoonUTC(dateISO));
}

/** "30 nov": formato curto para linhas estreitas */
export function formatDayMonthShort(dateISO: string): string {
  const month = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
    .format(atNoonUTC(dateISO))
    .replace(".", "");
  return `${Number(dateISO.slice(8, 10))} ${month}`;
}

/** "set", "out" (sem o ponto que o pt-BR põe nas abreviações) */
export function formatMonthShort(dateISO: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
    .format(atNoonUTC(dateISO))
    .replace(".", "");
}

/** Saudação pela hora local do usuário. */
export function greetingFor(hour: number): string {
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}
