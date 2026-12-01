"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { deleteTask } from "@/lib/actions/tasks";
import { queuedMessage, submitTaskCompletion } from "@/lib/offline/client";
import { overlayTaskCompleted } from "@/lib/offline/overlay";
import { usePendingEntry } from "@/lib/offline/store";
import { formatDisplayDate } from "@/lib/dates";
import { surfaceVariants } from "@/components/ui/surface";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Task } from "@/types/domain";

/** Prioridade: um ponto de cor (com rótulo para leitor de tela). Um selo de 40 px tiraria o título. */
const PRIORITY: Record<Task["priority"], { dot: string; label: string }> = {
  high: { dot: "bg-destructive", label: "Prioridade alta" },
  medium: { dot: "bg-warning", label: "Prioridade média" },
  low: { dot: "bg-muted-foreground", label: "Prioridade baixa" },
};

export function TaskListItem({
  task,
  today,
  index = 0,
  overdue = false,
}: {
  task: Task;
  today: string;
  index?: number;
  overdue?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const pendingEntry = usePendingEntry(`t:${task.id}`);
  const [completed, setCompleted] = useOptimistic(
    overlayTaskCompleted(pendingEntry, task.completed),
    (_current, next: boolean) => next,
  );

  /** Grava o estado desejado (não "alternar"): o "Desfazer" nunca inverte por engano. */
  function commit(next: boolean, announce: boolean) {
    startTransition(async () => {
      setCompleted(next);
      try {
        const outcome = await submitTaskCompletion(task.id, next);
        // Se o servidor recusar ("failed"), quem avisa é o motor da fila (uma vez só).
        if (outcome.status === "queued") {
          toast(queuedMessage(), { id: "task-feedback", duration: 4000 });
        } else if (outcome.status === "saved" && next && announce) {
          toast(`Tarefa concluída: ${task.title}`, {
            id: "task-feedback",
            duration: 6000,
            action: { label: "Desfazer", onClick: () => commit(false, false) },
          });
        }
      } catch {
        toast.error("Não foi possível atualizar a tarefa");
      }
    });
  }

  function handleToggle() {
    commit(!completed, true);
  }

  // Excluir pede confirmação num diálogo de vidro; quem apaga de fato é performDelete.
  function handleDelete() {
    setAskDelete(true);
  }

  function performDelete() {
    startTransition(async () => {
      try {
        await deleteTask(task.id);
        toast.success("Tarefa excluída");
      } catch {
        toast.error("Não foi possível excluir a tarefa");
      }
    });
  }

  const priority = PRIORITY[task.priority];

  return (
    <div
      data-ui="task-row"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className={cn(
        // Atrasada e ainda não feita: vidro com tom de perigo, para o estado saltar aos olhos.
        surfaceVariants({
          padding: "none",
          tone: completed ? "success" : overdue ? "danger" : "card",
        }),
        "animate-rise flex min-h-16 items-center transition-colors duration-200",
        completed && "border-transparent",
      )}
    >
      {/* [check 40] [título e horário] [prioridade] [editar 40] [excluir 40]: o check e o nome alinham com a linha de hábito */}
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={completed}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-l-2xl py-3 pl-4 pr-2 text-left outline-none transition-colors hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 active:bg-accent/60"
      >
        <span className="flex size-10 shrink-0 items-center justify-center">
          <span
            data-ui="check"
            className={cn(
              "flex size-8 items-center justify-center rounded-full border-2 transition-colors duration-200",
              completed
                ? "animate-check border-transparent bg-success text-success-foreground"
                : "border-input bg-card/80",
            )}
          >
            {completed ? <Check className="size-4" strokeWidth={3} /> : null}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block line-clamp-2 font-medium leading-snug transition-colors duration-200",
              completed && "text-muted-foreground line-through decoration-1",
            )}
          >
            {task.title}
          </span>
          {overdue || task.due_time ? (
            <span
              className={cn(
                "block text-xs",
                overdue && !completed ? "font-medium text-destructive" : "text-muted-foreground",
              )}
            >
              {overdue ? `Venceu em ${formatDisplayDate(task.due_date)}` : null}
              {overdue && task.due_time ? " · " : null}
              {task.due_time ? task.due_time.slice(0, 5) : null}
            </span>
          ) : null}
        </span>
        <span className={cn("size-2 shrink-0 rounded-full", priority.dot)} aria-hidden />
        <span className="sr-only">{priority.label}</span>
      </button>
      <button
        type="button"
        data-ui="icon-button"
        onClick={() => setEditing(true)}
        disabled={pending}
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label={`Editar tarefa ${task.title}`}
      >
        <Pencil className="size-5" />
      </button>
      <button
        type="button"
        data-ui="icon-button"
        onClick={handleDelete}
        disabled={pending}
        className="mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        aria-label={`Excluir tarefa ${task.title}`}
      >
        <Trash2 className="size-5" />
      </button>
      {editing ? (
        <TaskDialog open={editing} onOpenChange={setEditing} today={today} task={task} />
      ) : null}
      <ConfirmDialog
        open={askDelete}
        onOpenChange={setAskDelete}
        title={`Excluir a tarefa "${task.title}"?`}
        confirmLabel="Excluir"
        destructive
        onConfirm={() => {
          setAskDelete(false);
          performDelete();
        }}
      />
    </div>
  );
}
