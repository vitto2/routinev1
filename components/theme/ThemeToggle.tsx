"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";

const OPTIONS: SegmentedOption<string>[] = [
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
  { value: "system", label: "Sistema" },
];

const subscribe = () => () => {};

/** Escolha de aparência no padrão Segmented (vidro de campo, como os demais seletores). */
export function ThemeToggle() {
  const { theme = "system", setTheme } = useTheme();
  // O tema só é conhecido no navegador: evita marcar opção errada na hidratação.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <Segmented
      label="Aparência"
      value={mounted ? theme : ""}
      onChange={setTheme}
      options={OPTIONS}
    />
  );
}
