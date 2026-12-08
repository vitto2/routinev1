"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ScanLine, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addInventoryItem, closeInventory, removeInventoryItem } from "@/lib/actions/inventory";
import { playBeep, unlockBeep } from "@/lib/scanner/sound";
import { formatLabel } from "@/lib/scanner/geometry";
import { stampOf } from "@/lib/inventory/format";
import { CameraScanner, type ScanResult } from "@/components/scanner/CameraScanner";
import { ExportInventoryButton } from "@/components/inventory/ExportInventoryButton";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { SectionTitle } from "@/components/ui/section-title";
import { Surface } from "@/components/ui/surface";

export type InventoryItemView = { id: string; code: string; format: string; scanned_at: string };

export type InventoryView = {
  id: string;
  name: string;
  status: "open" | "closed";
  closed_at: string | null;
};

function countLabel(n: number): string {
  return n === 1 ? "1 equipamento" : `${n} equipamentos`;
}

/**
 * Tela de um inventário. Aberto: a câmera lê sem parar e cada código novo entra na lista na hora.
 * Encerrado: só leitura, com exportação. Um código repetido não entra de novo.
 */
export function InventoryPanel({
  inventory,
  initialItems,
  timezone,
}: {
  inventory: InventoryView;
  initialItems: InventoryItemView[];
  timezone: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [closing, setClosing] = useState(false);
  /** a câmera só abre depois do toque em "Começar leitura" (e esse toque libera o bipe) */
  const [reading, setReading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isClosing, startClosing] = useTransition();
  const [controlsTarget, setControlsTarget] = useState<HTMLDivElement | null>(null);
  /** códigos já na lista: checagem imediata, antes de ir ao servidor */
  const knownRef = useRef(new Set(initialItems.map((item) => item.code)));
  const isOpen = inventory.status === "open";

  const handleRead = (result: ScanResult) => {
    if (knownRef.current.has(result.text)) {
      toast.message("Esse código já está no inventário.", { id: "inventory-duplicate", duration: 2000 });
      return;
    }
    knownRef.current.add(result.text);
    playBeep();
    const optimistic: InventoryItemView = {
      id: `pending-${result.text}`,
      code: result.text,
      format: result.format,
      scanned_at: new Date().toISOString(),
    };
    setItems((prev) => [optimistic, ...prev]);
    toast.success(result.text, { id: `read-${result.text}`, duration: 1500 });

    addInventoryItem({ inventoryId: inventory.id, code: result.text, format: result.format }).catch(() => {
      // não gravou: tira da lista para a pessoa ler de novo
      knownRef.current.delete(result.text);
      setItems((prev) => prev.filter((item) => item.id !== optimistic.id));
      toast.error(`Não foi possível salvar ${result.text}. Leia de novo.`);
    });
  };

  const close = () => {
    setClosing(true);
    startClosing(async () => {
      try {
        await closeInventory(inventory.id);
        setConfirmOpen(false);
        router.refresh();
      } catch {
        toast.error("Não foi possível encerrar o inventário. Tente de novo.");
      } finally {
        setClosing(false);
      }
    });
  };

  const remove = (code: string) => {
    const previous = items;
    knownRef.current.delete(code);
    setItems((prev) => prev.filter((item) => item.code !== code));
    removeInventoryItem({ inventoryId: inventory.id, code }).catch(() => {
      knownRef.current.add(code);
      setItems(previous);
      toast.error(`Não foi possível remover ${code}. Tente de novo.`);
    });
  };

  const exportItems = items.map((item) => ({ code: item.code, format: item.format, scannedAt: item.scanned_at }));

  return (
    <div className="space-y-6">
      {isOpen && !reading ? (
        <Button
          size="lg"
          className="w-full"
          onClick={() => {
            unlockBeep();
            setReading(true);
          }}
        >
          <ScanLine aria-hidden />
          Começar leitura
        </Button>
      ) : null}
      {isOpen && reading ? <CameraScanner onRead={handleRead} controlsTarget={controlsTarget} /> : null}
      {!isOpen ? (
        <Notice icon={CheckCircle2} tone="success" badge="success" role="status">
          <p>
            Inventário encerrado
            {inventory.closed_at ? ` em ${stampOf(new Date(inventory.closed_at), timezone)}` : ""}. Ele pode ser
            consultado e exportado, mas não recebe mais códigos.
          </p>
        </Notice>
      ) : null}

      <Surface tone="card" padding="md" className="flex items-center gap-3">
        <IconBadge icon={ScanLine} tone={isOpen ? "primary" : "muted"} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{countLabel(items.length)} lidos</p>
          <p className="text-sm text-muted-foreground">{isOpen ? "Em andamento" : "Encerrado"}</p>
        </div>
      </Surface>

      <section className="space-y-3">
        <SectionTitle aside={<span>{items.length}</span>}>Lidos</SectionTitle>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum código lido ainda.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id}>
                <ListRow
                  title={<span className="font-mono">{item.code}</span>}
                  subtitle={`${formatLabel(item.format)} · ${stampOf(new Date(item.scanned_at), timezone)}`}
                  trailing={
                    isOpen ? (
                      <IconButton icon={Trash2} label={`Remover ${item.code}`} onClick={() => remove(item.code)} />
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-2">
        <ExportInventoryButton name={inventory.name} items={exportItems} timezone={timezone} />
        {isOpen ? (
          <Button size="lg" variant="default" onClick={() => setConfirmOpen(true)} disabled={isClosing}>
            Encerrar inventário
          </Button>
        ) : null}
      </div>

      {/* controles da câmera (câmera, zoom) ficam no fim da página; o CameraScanner os desenha aqui */}
      <div ref={setControlsTarget} className="space-y-4" />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Encerrar inventário?"
        description={`${countLabel(items.length)} lidos. Depois de encerrado, o inventário não recebe mais códigos. Você ainda pode consultar e exportar.`}
        confirmLabel="Encerrar"
        cancelLabel="Continuar lendo"
        pending={closing}
        onConfirm={close}
      />
    </div>
  );
}
