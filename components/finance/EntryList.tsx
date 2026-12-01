import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow } from "@/components/ui/list-row";
import { findCategory, findPayment } from "@/lib/finance/catalog";
import { occurrenceDate, type Occurrence } from "@/lib/finance/summary";
import { formatLongDate } from "@/lib/dates/long";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Lançamentos do mês agrupados por dia, em ordem cronológica (como um calendário). */
export function EntryList({ occurrences }: { occurrences: Occurrence[] }) {
  const dated = occurrences
    .map((occurrence) => ({ occurrence, date: occurrenceDate(occurrence.entry, occurrence.month) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.occurrence.entry.description.localeCompare(b.occurrence.entry.description));

  const groups: { date: string; items: Occurrence[] }[] = [];
  for (const { occurrence, date } of dated) {
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(occurrence);
    else groups.push({ date, items: [occurrence] });
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.date} className="space-y-2">
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {formatLongDate(group.date)}
          </h3>
          <ul className="space-y-2">
            {group.items.map((occurrence) => (
              <li key={`${occurrence.entry.id}-${occurrence.month}`}>
                <EntryRow occurrence={occurrence} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EntryRow({ occurrence }: { occurrence: Occurrence }) {
  const { entry, cents, parcel, status } = occurrence;
  const category = findCategory(entry.category);
  const payment = findPayment(entry.payment_method);
  const income = entry.kind === "income";

  const details = [
    payment.label,
    category.label,
    parcel ? `parcela ${parcel.index} de ${parcel.total}` : null,
    status === "done" ? "feita" : status === "pending" ? "a vencer" : null,
    entry.recurring ? "fixo mensal" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListRow
      href={`/financeiro/${entry.id}`}
      leading={<IconBadge icon={category.icon} tone={category.tone} />}
      title={entry.description}
      subtitle={details}
      trailing={
        <span className={cn("shrink-0 font-semibold tabular-nums", income && "text-success")}>
          {income ? "+ " : ""}
          {formatBRL(cents)}
        </span>
      }
    />
  );
}
