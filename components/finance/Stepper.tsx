import { Minus, Plus } from "lucide-react";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/** Contador com − e +: valor em texto, limites e botões de 40 px (veja docs/DESIGN.md). */
export function Stepper({
  label,
  valueText,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className={cn(surfaceVariants({ tone: "inset", padding: "md" }), "flex flex-col gap-3")}>
      <p className="font-medium">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={`Diminuir: ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="flex size-10 items-center justify-center rounded-full border border-input bg-card/80 transition-transform duration-150 active:scale-90 disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="flex-1 text-center font-semibold">{valueText}</span>
        <button
          type="button"
          aria-label={`Aumentar: ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="flex size-10 items-center justify-center rounded-full border border-input bg-card/80 transition-transform duration-150 active:scale-90 disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
