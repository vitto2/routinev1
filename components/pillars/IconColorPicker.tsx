"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { PILLAR_ICONS, PALETTE, accentStyles, readableOn } from "@/lib/constants/appearance";

/**
 * Escolha de ícone do pilar e do hábito. Alvo de 44 px. O ícone escolhido ganha a cor do
 * pilar/hábito, uma borda da mesma cor e fundo tingido; os demais são vidro (docs/DESIGN.md).
 */
export function IconPicker({
  value,
  onChange,
  color,
}: {
  value: string | null;
  onChange: (icon: string) => void;
  color?: string | null;
}) {
  const accent = accentStyles(color);

  return (
    <div role="group" aria-label="Ícone" className="grid grid-cols-6 justify-items-center gap-2">
      {PILLAR_ICONS.map(({ name, label, icon: Icon }) => {
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            onClick={() => onChange(name)}
            style={active ? accent.bubble : undefined}
            className={cn(
              "flex size-11 items-center justify-center rounded-xl border-2 backdrop-blur-xl transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active
                ? "border-current ring-2 ring-current ring-offset-2 ring-offset-transparent"
                : "border-white/60 bg-muted/70 text-foreground hover:bg-accent/70 dark:border-white/15",
            )}
          >
            <Icon className="size-5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

/**
 * Paleta de cor do pilar/hábito, em grade de 4 colunas (2 linhas de 4 no celular). Alvo de 44 px.
 * A cor escolhida ganha um anel na cor do texto, com respiro transparente (mostra o vidro) e um check.
 */
export function ColorPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (color: string) => void;
}) {
  return (
    <div role="group" aria-label="Cor" className="grid grid-cols-4 justify-items-center gap-3">
      {PALETTE.map(({ name, value: hex }) => {
        const active = value === hex;
        return (
          <button
            key={hex}
            type="button"
            aria-pressed={active}
            aria-label={name}
            title={name}
            onClick={() => onChange(hex)}
            style={{ backgroundColor: hex, color: readableOn(hex) }}
            className={cn(
              "flex size-11 items-center justify-center rounded-full shadow-sm transition-[transform,box-shadow] duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active
                ? "scale-105 ring-2 ring-foreground ring-offset-2 ring-offset-transparent"
                : "ring-0",
            )}
          >
            {active ? <Check className="size-5" strokeWidth={3} aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
