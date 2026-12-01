import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Superfície padrão do app: vidro (Liquid Glass). Toda superfície usa esta receita (raio, borda,
 * brilho e respiro), para que nenhum cartão tenha profundidade ou espaçamento diferente. Veja
 * docs/DESIGN.md e docs/PLANO_V3.md.
 *
 * - card: vidro, conteúdo principal
 * - hero: vidro com uma luz de cor no canto; um por tela, para o número principal
 * - inset: rebaixado, sem vidro (fundos de grupo e dicas)
 * - success / warning / danger: vidro com um leve tom do estado
 * - dashed: lugar vazio
 *
 * Não combine estas receitas com `bg-*` no mesmo elemento: o fundo já vem do vidro.
 */
export const surfaceVariants = cva("border", {
  variants: {
    tone: {
      card: "glass rounded-2xl border-white/40 text-card-foreground dark:border-white/10",
      hero: "glass rounded-3xl border-white/50 bg-gradient-to-br from-primary/20 via-primary/5 to-transparent text-card-foreground dark:border-white/10",
      inset: "rounded-2xl border-transparent bg-muted/55 text-foreground backdrop-blur-xl",
      success:
        "glass rounded-2xl border-success/30 bg-gradient-to-br from-success/12 to-success/12 text-card-foreground",
      warning:
        "glass rounded-2xl border-warning/30 bg-gradient-to-br from-warning/12 to-warning/12 text-foreground",
      danger:
        "glass rounded-2xl border-destructive/30 bg-gradient-to-br from-destructive/10 to-destructive/10 text-foreground",
      dashed: "rounded-2xl border-dashed border-muted-foreground/40 bg-card/40 text-foreground backdrop-blur-xl",
    },
    padding: {
      none: "",
      /** linha de lista: 16 px nas laterais, 12 px em cima e embaixo */
      row: "px-4 py-3",
      /** cartão de conteúdo: 16 px em tudo */
      md: "p-4",
    },
    interactive: {
      true: "glass-interactive cursor-pointer transition-[transform,box-shadow] duration-200 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      false: "",
    },
  },
  defaultVariants: { tone: "card", padding: "md", interactive: false },
});

export function Surface({
  className,
  tone,
  padding,
  interactive,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof surfaceVariants>) {
  return (
    <div
      data-ui="surface"
      className={cn(surfaceVariants({ tone, padding, interactive }), className)}
      {...props}
    />
  );
}
