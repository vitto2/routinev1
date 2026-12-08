import { toCsv } from "@/lib/export/csv";
import { formatLabel } from "@/lib/scanner/geometry";

export type InventoryExportItem = { code: string; format: string; scannedAt: string };

/** Nome padrão de um inventário novo, com dia e hora: "Inventário 08/12 10:30". */
export function defaultInventoryName(date: Date, timeZone?: string): string {
  const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone });
  const hour = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone });
  return `Inventário ${day.format(date)} ${hour.format(date)}`;
}

/** "08/12/2026 10:30:00", montado das partes para ficar igual em qualquer navegador (sem vírgula). */
export function stampOf(date: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/** CSV de um inventário: uma linha por equipamento lido, com o nome do inventário em cada linha. */
export function inventoryCsv(name: string, items: InventoryExportItem[], timeZone?: string): string {
  return toCsv(
    ["Inventário", "Código", "Formato", "Lido em"],
    items.map((item) => [name, item.code, formatLabel(item.format), stampOf(new Date(item.scannedAt), timeZone)]),
  );
}
