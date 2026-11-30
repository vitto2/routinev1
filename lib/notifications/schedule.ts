import { formatInTimeZone } from "date-fns-tz";

/** Horários sugeridos para os avisos do atalho (cada um configura os seus no iPhone). */
export const NUDGE_HOURS = [9, 12, 15, 18, 21] as const;

export interface LocalMoment {
  date: string; // YYYY-MM-DD no fuso do usuário
  hour: number;
  minutes: number; // minutos desde 00:00 local
}

export function localMoment(now: Date, timezone: string): LocalMoment {
  const date = formatInTimeZone(now, timezone, "yyyy-MM-dd");
  const hour = Number(formatInTimeZone(now, timezone, "H"));
  const minute = Number(formatInTimeZone(now, timezone, "m"));
  return { date, hour, minutes: hour * 60 + minute };
}

export function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

const TITLE_MAX_CHARS = 40;

/** Nomes para o texto do aviso: "Pagar conta, Ligar para o dentista e mais 2". */
export function summarizeTitles(titles: string[], max = 3): string {
  const names = titles.map((title) => {
    const clean = title.replace(/\s+/g, " ").trim() || "Sem título";
    // Array.from corta por caractere (emoji conta como um), sem partir um símbolo ao meio.
    const chars = Array.from(clean);
    return chars.length > TITLE_MAX_CHARS
      ? `${chars.slice(0, TITLE_MAX_CHARS - 1).join("").trimEnd()}…`
      : clean;
  });
  const shown = names.slice(0, max).join(", ");
  const rest = names.length - max;
  return rest > 0 ? `${shown} e mais ${rest}` : shown;
}
