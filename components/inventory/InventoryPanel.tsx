"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Pause, Play, Plus, RotateCcw, ScanLine, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { changeInventoryStatus } from "@/lib/actions/inventory";
import { applyPendingItems, type InventoryItemView } from "@/lib/inventory/merge";
import { canEdit, STATUS_LABEL, type InventoryStatus } from "@/lib/inventory/status";
import { stampOf } from "@/lib/inventory/format";
import { flushPending, onDiscarded, submitInventoryItem } from "@/lib/offline/client";
import { pendingInventoryCount, pendingStore, usePendingInventory } from "@/lib/offline/store";
import { releaseBeep, unlockBeep } from "@/lib/scanner/feedback";
import { formatLabel } from "@/lib/scanner/geometry";
import { CameraScanner, type ReadOutcome, type ScanResult } from "@/components/scanner/CameraScanner";
import { DeleteInventoryDialog } from "@/components/inventory/DeleteInventoryDialog";
import { ExportInventoryButton } from "@/components/inventory/ExportInventoryButton";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { SectionTitle } from "@/components/ui/section-title";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export type { InventoryItemView };

export type InventoryView = {
  id: string;
  name: string;
  status: InventoryStatus;
  closed_at: string | null;
  /** quando o inventário foi criado: o nome pode mudar, a data não */
  createdAt: string;
};

/** Quanto tempo a linha recém-lida fica destacada na lista. */
const HIGHLIGHT_MS = 2500;

function countLabel(n: number): string {
  return n === 1 ? "1 equipamento" : `${n} equipamentos`;
}

/**
 * Tela de um inventário. Em andamento, a câmera lê sem parar. Pausado, dá para digitar ou remover
 * códigos e continuar depois. Encerrado, só leitura e exportação (reabrir para editar).
 *
 * Cada código vai ao banco assim que é lido, pela fila offline: sem internet ele fica guardado no
 * aparelho e é enviado quando a conexão voltar. Encerrar só acontece com a fila vazia.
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
  /** a câmera só abre depois do toque em "Começar leitura" (e esse toque libera o bipe) */
  const [reading, setReading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const [controlsTarget, setControlsTarget] = useState<HTMLDivElement | null>(null);
  const pending = usePendingInventory(inventory.id);
  const pendingCodes = new Set(pending.map((entry) => entry.code));
  /** códigos já na lista: checagem imediata, antes de qualquer ida ao servidor */
  const knownRef = useRef(new Set(initialItems.map((item) => item.code)));
  /** itens tirados da lista: se o servidor recusar a remoção, eles voltam */
  const removedRef = useRef(new Map<string, InventoryItemView>());
  const highlightTimerRef = useRef<number | undefined>(undefined);
  const { status, closed_at: closedAt } = inventory;
  const editable = canEdit(status);

  useEffect(() => {
    knownRef.current = new Set(items.map((item) => item.code));
  }, [items]);

  // leituras feitas sem internet (e ainda não enviadas) entram na lista ao abrir a tela de novo
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const entries = Object.values(pendingStore.get()).filter(
        (entry) => entry.kind === "inventory-item" && entry.inventoryId === inventory.id,
      );
      if (entries.length === 0) return;
      setItems((prev) => applyPendingItems(prev, entries));
      void flushPending();
    });
    return () => {
      active = false;
    };
  }, [inventory.id]);

  // o servidor recusou um item de vez: a lista volta a mostrar o que existe de fato
  useEffect(
    () =>
      onDiscarded((entry) => {
        if (entry.kind !== "inventory-item" || entry.inventoryId !== inventory.id) return;
        if (entry.present) {
          setItems((prev) => prev.filter((item) => item.code !== entry.code));
          return;
        }
        const removed = removedRef.current.get(entry.code);
        if (removed) setItems((prev) => (prev.some((item) => item.code === entry.code) ? prev : [removed, ...prev]));
      }),
    [inventory.id],
  );

  // bipe e áudio voltam ao padrão ao sair da tela
  useEffect(() => () => releaseBeep(), []);

  const flashHighlight = (code: string) => {
    setHighlight(code);
    window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
  };

  /** Entra com um código (lido ou digitado): aparece na hora e vai para a fila de envio. */
  const addCode = (rawCode: string, format: string): ReadOutcome => {
    const code = rawCode.trim();
    if (knownRef.current.has(code)) return "duplicate";
    knownRef.current.add(code);
    removedRef.current.delete(code);

    const scannedAt = new Date().toISOString();
    setItems((prev) => [{ id: `local-${code}`, code, format, scanned_at: scannedAt }, ...prev]);
    flashHighlight(code);

    submitInventoryItem({ inventoryId: inventory.id, code, format, scannedAt, present: true }).catch((error: unknown) => {
      // a fila não aceitou o código (ex.: armazenamento cheio): tira da lista para lerem de novo
      knownRef.current.delete(code);
      setItems((prev) => prev.filter((item) => item.code !== code));
      toast.error(error instanceof Error ? error.message : `Não foi possível salvar ${code}. Leia de novo.`);
    });
    return "added";
  };

  const handleRead = (result: ScanResult): ReadOutcome => addCode(result.text, result.format);

  const removeCode = (code: string) => {
    const item = items.find((entry) => entry.code === code);
    if (!item) return;
    knownRef.current.delete(code);
    removedRef.current.set(code, item);
    setItems((prev) => prev.filter((entry) => entry.code !== code));

    submitInventoryItem({
      inventoryId: inventory.id,
      code,
      format: item.format,
      scannedAt: item.scanned_at,
      present: false,
    }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : `Não foi possível remover ${code}.`);
    });
  };

  const submitManual = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = manual.trim();
    if (!code) return;
    if (code.length > 500) {
      toast.error("Use até 500 caracteres.");
      return;
    }
    if (addCode(code, "Digitado") === "duplicate") {
      toast.message("Esse código já está no inventário.", { id: "inventory-duplicate", duration: 2000 });
      return;
    }
    setManual("");
  };

  /** Pede a mudança de estado ao servidor e atualiza a página. Devolve se deu certo. */
  async function requestStatus(to: InventoryStatus): Promise<boolean> {
    try {
      const result = await changeInventoryStatus({ inventoryId: inventory.id, to });
      if ("rejected" in result) {
        toast.error(result.rejected);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      toast.error("Sem conexão com o servidor. Tente de novo quando a conexão voltar.");
      return false;
    }
  }

  const startReading = () => {
    unlockBeep();
    setReading(true);
  };

  const pause = () => startBusy(async () => {
    if (await requestStatus("paused")) setReading(false);
  });

  const resume = () => {
    unlockBeep();
    startBusy(async () => {
      if (await requestStatus("open")) setReading(true);
    });
  };

  const reopen = () => startBusy(async () => {
    await requestStatus("paused");
  });

  const close = () => startBusy(async () => {
    // o que ainda está na fila precisa chegar ao banco antes de fechar, senão a alteração seria recusada
    await flushPending();
    const waiting = pendingInventoryCount(inventory.id);
    if (waiting > 0) {
      toast.error(`Ainda há ${waiting} código(s) sem envio. Conecte-se à internet e tente de novo.`);
      return;
    }
    if (await requestStatus("closed")) {
      setConfirmOpen(false);
      setReading(false);
    }
  });

  /** Apagar só com a fila vazia: o que ainda não chegou ao banco não pode sumir junto com o inventário. */
  const openDelete = () => startBusy(async () => {
    await flushPending();
    const waiting = pendingInventoryCount(inventory.id);
    if (waiting > 0) {
      toast.error(`Ainda há ${waiting} código(s) sem envio. Conecte-se à internet e tente de novo.`);
      return;
    }
    setDeleteOpen(true);
  });

  const exportItems =items.map((item) => ({ code: item.code, format: item.format, scannedAt: item.scanned_at }));

  return (
    <div className="space-y-6">
      {/* ações de estado no topo, sem precisar rolar a lista: a principal muda com o estado; Pausar e Encerrar ficam juntos */}
      <div className="space-y-2">
        {status === "open" && !reading ? (
          <Button size="lg" className="w-full" onClick={startReading}>
            <ScanLine aria-hidden />
            Começar leitura
          </Button>
        ) : null}

        {status === "paused" ? (
          <Button size="lg" className="w-full" onClick={resume} disabled={busy}>
            <Play aria-hidden />
            Continuar leitura
          </Button>
        ) : null}

        {status === "closed" ? (
          <Button size="lg" variant="outline" className="w-full" onClick={reopen} disabled={busy}>
            <RotateCcw aria-hidden />
            Reabrir para editar
          </Button>
        ) : null}

        {editable ? (
          <div className="flex gap-2">
            {status === "open" ? (
              <Button size="lg" variant="outline" className="flex-1" onClick={pause} disabled={busy}>
                <Pause aria-hidden />
                Pausar
              </Button>
            ) : null}
            <Button size="lg" variant="outline" className="flex-1" onClick={() => setConfirmOpen(true)} disabled={busy}>
              Encerrar
            </Button>
          </div>
        ) : null}
      </div>

      {status === "open" && reading ? (
        <CameraScanner onRead={handleRead} controlsTarget={controlsTarget} />
      ) : null}

      {status === "paused" ? (
        <Notice icon={Pause} tone="inset" badge="muted" role="status">
          <p>Pausado: a câmera está desligada. Você pode digitar ou remover códigos, e continuar a leitura depois.</p>
        </Notice>
      ) : null}

      {status === "closed" ? (
        <Notice icon={CheckCircle2} tone="success" badge="success" role="status">
          <p>
            Inventário encerrado{closedAt ? ` em ${stampOf(new Date(closedAt), timezone)}` : ""}. Ele pode ser consultado e
            exportado. Para editar, reabra.
          </p>
        </Notice>
      ) : null}

      <Surface tone="card" padding="md" className="flex items-center gap-3">
        <IconBadge icon={ScanLine} tone={status === "open" ? "primary" : "muted"} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{countLabel(items.length)} lidos</p>
          <p className="text-sm text-muted-foreground">
            {STATUS_LABEL[status]} ·{" "}
            {pending.length > 0 ? `${pending.length} aguardando envio` : "tudo salvo"}
          </p>
          <p className="text-sm text-muted-foreground">Criado em {stampOf(new Date(inventory.createdAt), timezone)}</p>
        </div>
      </Surface>

      {editable ? (
        <form onSubmit={submitManual} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field id="manual-code" label="Digitar código">
              {(props) => (
                <Input
                  {...props}
                  value={manual}
                  onChange={(event) => setManual(event.target.value)}
                  placeholder="Ex.: CT60-L0N-BRC210E"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={500}
                  className="font-mono"
                />
              )}
            </Field>
          </div>
          <Button type="submit" variant="outline" disabled={!manual.trim()}>
            <Plus aria-hidden />
            Adicionar
          </Button>
        </form>
      ) : null}

      <section className="space-y-3">
        <SectionTitle aside={<span>{items.length}</span>}>Lidos</SectionTitle>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum código lido ainda.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.code}>
                <ListRow
                  className={cn(highlight === item.code && "bg-success/10 ring-2 ring-success")}
                  title={<span className="font-mono">{item.code}</span>}
                  subtitle={`${formatLabel(item.format)} · ${stampOf(new Date(item.scanned_at), timezone)}${
                    pendingCodes.has(item.code) ? " · aguardando envio" : ""
                  }`}
                  trailing={
                    editable ? (
                      <IconButton icon={Trash2} label={`Remover ${item.code}`} onClick={() => removeCode(item.code)} />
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
        <Button size="lg" variant="outline" className="w-full text-destructive" onClick={openDelete} disabled={busy}>
          <Trash2 aria-hidden />
          Apagar inventário
        </Button>
      </div>

      {/* controles da câmera (câmera, zoom) ficam no fim da página; o CameraScanner os desenha aqui */}
      <div ref={setControlsTarget} className="space-y-4" />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Encerrar inventário?"
        description={`${countLabel(items.length)} lidos. Depois de encerrado, o inventário só muda se for reaberto. Você ainda pode consultar e exportar.`}
        confirmLabel="Encerrar"
        cancelLabel="Continuar"
        pending={busy}
        onConfirm={close}
      />

      <DeleteInventoryDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        inventoryId={inventory.id}
        name={inventory.name}
        items={exportItems}
        timezone={timezone}
      />
    </div>
  );
}
