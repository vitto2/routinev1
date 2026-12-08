/**
 * Variações de cada quadro, pelo índice: 0 normal; 1 invertido (etiqueta de barra branca sobre
 * preto só lê invertida); 2 girado (código segurado de lado); 3 girado e invertido.
 */
export const VARIANT_COUNT = 4;

const ALL_VARIANTS = Array.from({ length: VARIANT_COUNT }, (_, i) => i);

/** Rotação e inversão de uma variação. */
export function variantFlags(variant: number): { rotate: boolean; invert: boolean } {
  return { rotate: variant >= 2, invert: variant % 2 === 1 };
}

/**
 * Ordem das variações para os próximos quadros. A que leu código por último entra em metade dos
 * quadros, porque a etiqueta costuma ser do mesmo tipo e tende a ler de novo; as outras se revezam
 * no resto, para não perder um código que mudou de posição. Sem variação conhecida, todas dividem
 * os quadros igualmente.
 */
export function variantOrder(preferred: number | null): number[] {
  if (preferred === null) return [...ALL_VARIANTS];
  const others = ALL_VARIANTS.filter((v) => v !== preferred);
  return others.flatMap((v) => [preferred, v]);
}
