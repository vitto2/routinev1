import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconLink } from "@/components/ui/icon-button";
import { addMonths, monthLabel } from "@/lib/dates";

/** Troca de mês: cada seta é um link, então funciona sem JavaScript. */
export function MonthSwitch({ month, hrefFor }: { month: string; hrefFor: (month: string) => string }) {
  const label = monthLabel(month);
  return (
    <div className="flex items-center justify-between gap-3">
      <IconLink href={hrefFor(addMonths(month, -1))} icon={ChevronLeft} label="Mês anterior" />
      <h2 className="font-display min-w-0 truncate text-xl font-bold">
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </h2>
      <IconLink href={hrefFor(addMonths(month, 1))} icon={ChevronRight} label="Próximo mês" />
    </div>
  );
}
