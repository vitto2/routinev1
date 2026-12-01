import { DEFAULT_ACCENT } from "@/lib/constants/appearance";

/** Uma fonte de luz: a cor do hábito e a força (0 a 1), que cresce com os dias seguidos. */
export interface LightSource {
  color: string;
  strength: number;
}

/** Posições fixas: as manchas não andam, só mudam de cor e de intensidade. */
const ANCHORS = ["10% 6%", "94% 34%", "6% 66%", "90% 92%"];

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * "Luz da rotina" (docs/PLANO_V3.md): cada hábito em sequência acende uma mancha de luz com a
 * sua cor, atrás do conteúdo. O vidro dos cartões desfoca e reflete isto. Sem animação em loop.
 */
export function LightField({ sources }: { sources: LightSource[] }) {
  const layers = sources.slice(0, ANCHORS.length).map((source, i) => {
    // A cor vem do banco: só entra no CSS se for um hex de 6 dígitos.
    const color = HEX.test(source.color) ? source.color : DEFAULT_ACCENT;
    const strength = Math.min(1, Math.max(0, source.strength));
    const alpha = Math.round(14 + strength * 30);
    return `radial-gradient(circle at ${ANCHORS[i]}, color-mix(in oklab, ${color} ${alpha}%, transparent) 0, transparent 44%)`;
  });

  if (layers.length === 0) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ backgroundImage: layers.join(", ") }}
    />
  );
}
