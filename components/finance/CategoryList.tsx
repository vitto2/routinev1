import { IconBadge } from "@/components/ui/icon-badge";
import { findCategory, TONE_BAR } from "@/lib/finance/catalog";
import type { Share } from "@/lib/finance/summary";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Gastos por categoria: a barra mostra a parte de cada uma no total de saídas do mês. */
export function CategoryList({ items }: { items: Share[] }) {
  return (
    <ul className="space-y-4">
      {items.map((item) => {
        const category = findCategory(item.key);
        return (
          <li key={item.key} className="space-y-2">
            <div className="flex items-center gap-3">
              <IconBadge icon={category.icon} tone={category.tone} size="sm" />
              <span className="min-w-0 flex-1 truncate font-medium">{category.label}</span>
              <span className="font-semibold tabular-nums">{formatBRL(item.cents)}</span>
              <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{item.percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div
                className={cn("h-full rounded-full transition-[width] duration-500", TONE_BAR[category.tone])}
                style={{ width: `${item.percent}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
