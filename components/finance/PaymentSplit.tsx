import { findPayment, TONE_BAR } from "@/lib/finance/catalog";
import type { Share } from "@/lib/finance/summary";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Formas de pagamento das saídas: barra empilhada (proporcional ao valor) e legenda com valor e %. */
export function PaymentSplit({ items }: { items: Share[] }) {
  return (
    <div className="space-y-4">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        {items.map((item) => {
          const payment = findPayment(item.key);
          return (
            <div
              key={item.key}
              className={cn("h-full rounded-full", TONE_BAR[payment.tone])}
              style={{ flexGrow: item.cents, flexBasis: 0 }}
            />
          );
        })}
      </div>
      <ul className="space-y-3">
        {items.map((item) => {
          const payment = findPayment(item.key);
          const Icon = payment.icon;
          return (
            <li key={item.key} className="flex items-center gap-3">
              <span className={cn("size-3 shrink-0 rounded-full", TONE_BAR[payment.tone])} aria-hidden />
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{payment.label}</span>
              <span className="text-sm font-semibold tabular-nums">{formatBRL(item.cents)}</span>
              <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{item.percent}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
