import type { BankIgnoredReason } from "@/types/database.types";

/** Depois desse tempo sem sincronizar, a revisão atualiza sozinha ao abrir. */
export const STALE_AFTER_MS = 12 * 60 * 60 * 1000;

export function isStale(lastSyncedAt: string | null, nowMs = Date.now()): boolean {
  return !lastSyncedAt || nowMs - Date.parse(lastSyncedAt) > STALE_AFTER_MS;
}

const ITEM_STATUS_LABELS: Record<string, string> = {
  UPDATED: "Conectado",
  UPDATING: "Atualizando no Pluggy",
  OUTDATED: "Dados podem estar desatualizados",
  LOGIN_ERROR: "Precisa reconectar",
  WAITING_USER_INPUT: "Falta uma confirmação no banco",
};

export function itemStatusLabel(status: string | null): string {
  if (!status) return "Ainda não verificado";
  return ITEM_STATUS_LABELS[status] ?? status;
}

/** Motivo que impede a leitura agora, ou null quando dá para ler. */
export function blockingItemProblem(status: string): string | null {
  if (status === "LOGIN_ERROR") {
    return "O Nubank pediu nova autorização. Abra o Meu Pluggy, reconecte a conta e sincronize de novo.";
  }
  if (status === "WAITING_USER_INPUT") {
    return "Falta uma confirmação no app do banco. Conclua no Meu Pluggy e sincronize de novo.";
  }
  return null;
}

/** "há 3 min", "há 2 h", "há 1 dia", ou "nunca". */
export function timeAgoLabel(iso: string | null, nowMs = Date.now()): string {
  if (!iso) return "nunca";
  const minutes = Math.floor(Math.max(0, nowMs - Date.parse(iso)) / 60000);
  if (minutes < 1) return "há instantes";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

const IGNORED_LABELS: Record<BankIgnoredReason, string> = {
  card_payment: "Pagamento de fatura",
  card_credit: "Estorno ou pagamento do cartão",
  rule: "Regra sua",
  manual: "Você ignorou",
};

export function ignoredReasonLabel(reason: BankIgnoredReason | null): string {
  return reason ? IGNORED_LABELS[reason] : "Ignorada";
}
