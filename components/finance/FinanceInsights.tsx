import { Lightbulb } from "lucide-react";
import { Panel } from "@/components/ui/panel";

/** Leitura do mês: frases calculadas a partir dos lançamentos (monthInsights). */
export function FinanceInsights({ lines }: { lines: string[] }) {
  return (
    <Panel icon={Lightbulb} title="Leitura do mês">
      <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Panel>
  );
}
