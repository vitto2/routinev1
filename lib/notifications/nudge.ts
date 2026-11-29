import {
  EVENING_HOURS,
  NUDGE_HOURS,
  dueNudgeSlot,
  nudgeKey,
  plural,
  summarizeTitles,
} from "@/lib/notifications/schedule";

export interface NudgeInput {
  slot: number;
  date: string; // hoje, no fuso do usuário
  overdue: string[]; // tarefas atrasadas, da mais antiga para a mais nova
  today: string[]; // tarefas de hoje, por horário
  habitsLeft: number; // hábitos de hoje ainda não feitos (entram só no primeiro aviso do dia)
}

export interface NudgeMessage {
  title: string;
  body: string;
  tag: string;
}

/**
 * Monta o aviso de tarefas pendentes de um horário. Devolve null quando não há nada pendente.
 * A tag inclui dia e horário: cada aviso chega como novo e não substitui o anterior na tela.
 */
export function buildNudge(input: NudgeInput): NudgeMessage | null {
  const isFirst = input.slot === NUDGE_HOURS[0];

  const lines = [
    isFirst && input.habitsLeft > 0
      ? `${plural(input.habitsLeft, "hábito pendente", "hábitos pendentes")}.`
      : null,
    input.overdue.length > 0 ? `Atrasadas: ${summarizeTitles(input.overdue)}.` : null,
    input.today.length > 0 ? `Hoje: ${summarizeTitles(input.today)}.` : null,
  ].filter((line): line is string => line !== null);

  if (lines.length === 0) return null;

  const title = isFirst
    ? "Seu dia no Routine"
    : input.slot >= EVENING_HOURS.from
      ? "Não esqueça de hoje"
      : "Tarefas pendentes";

  return {
    title,
    body: lines.join(" "),
    tag: `routine-pending-${nudgeKey(input.date, input.slot)}`,
  };
}

/**
 * Horário de aviso que precisa sair agora, ou null. Cada horário sai uma vez por dia: se a
 * última chave guardada já é deste dia e horário, não repete. Se o cron atrasou e passou mais
 * de um horário, sai um aviso só, do horário mais recente (sem acumular avisos atrasados).
 */
export function nudgeSlotDue(
  lastKey: string | null | undefined,
  date: string,
  hour: number,
): number | null {
  const slot = dueNudgeSlot(hour);
  if (slot === null) return null;
  return lastKey === nudgeKey(date, slot) ? null : slot;
}
