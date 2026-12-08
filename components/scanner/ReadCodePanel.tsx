"use client";

import { useState } from "react";
import { Copy, RefreshCw, ScanLine, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { Surface } from "@/components/ui/surface";
import { CameraScanner, type ScanResult } from "@/components/scanner/CameraScanner";
import { NewInventoryButton } from "@/components/inventory/NewInventoryButton";
import { formatLabel, shareableText } from "@/lib/scanner/geometry";

/**
 * Leitura avulsa: lê um código, mostra o resultado e oferece compartilhar, copiar ou iniciar um
 * inventário. Ao ler, a câmera é desmontada e a tela de resultado toma o lugar dela.
 */
export function ReadCodePanel() {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [round, setRound] = useState(0);
  const hasShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const share = async () => {
    if (!result) return;
    try {
      await navigator.share({ text: shareableText(result.text) });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      toast.error("Não foi possível compartilhar. Use Copiar.");
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(shareableText(result.text));
      toast.success("Código copiado");
    } catch {
      toast.error("Não foi possível copiar. Segure o texto para selecioná-lo.");
    }
  };

  if (!result) {
    return (
      <div className="space-y-6">
        <CameraScanner key={round} onRead={setResult} />
        <NewInventoryButton className="w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Surface tone="success" padding="md" className="space-y-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <IconBadge icon={ScanLine} tone="success" />
          <div className="min-w-0">
            <p className="font-semibold">Código lido</p>
            <p className="text-sm text-muted-foreground">{formatLabel(result.format)}</p>
          </div>
        </div>
        <p className="break-all rounded-xl bg-muted/70 p-3 font-mono text-base">{result.text}</p>
        <div className="grid gap-2">
          {hasShare ? (
            <Button size="lg" onClick={share}>
              <Share2 aria-hidden />
              Compartilhar
            </Button>
          ) : null}
          <Button size="lg" variant={hasShare ? "outline" : "default"} onClick={copy}>
            <Copy aria-hidden />
            Copiar
          </Button>
          <Button variant="ghost" onClick={() => {
            setResult(null);
            setRound((r) => r + 1);
          }}>
            <RefreshCw aria-hidden />
            Escanear outro código
          </Button>
        </div>
      </Surface>
      <NewInventoryButton className="w-full" />
    </div>
  );
}
