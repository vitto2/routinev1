"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";

const OPTIONS: SegmentedOption<string>[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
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
