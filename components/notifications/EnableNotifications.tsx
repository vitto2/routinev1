"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Bell, BellOff, BellRing } from "lucide-react";
import {
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
} from "@/lib/actions/push";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { isValidVapidPublicKey } from "@/lib/notifications/vapid";

type Status =
  | "checking"
  | "unsupported" // navegador sem Push (ou iPhone fora do app instalado)
  | "unconfigured" // servidor sem chaves VAPID
  | "dev" // service worker só roda em produção
  | "denied"
  | "off"
  | "on";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

/** Na primeira visita o service worker leva alguns segundos para ativar. Passado o prazo, avisa em vez de travar. */
const SW_READY_TIMEOUT_MS = 10_000;

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function isIOSDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Registro com o service worker já ATIVO. Não basta getRegistration(): logo após a primeira
 * visita ele existe, mas ainda está instalando, e o subscribe() falha nesse estado.
 */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return withTimeout(navigator.serviceWorker.ready, SW_READY_TIMEOUT_MS);
}

/** Mensagem para uma falha ao criar a assinatura no navegador. O nome do erro ajuda a diagnosticar. */
function explainFailure(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? "";
  const message = (error as { message?: string } | null)?.message ?? "";

  if (message === "timeout") {
    return "O serviço de notificações demorou para iniciar. Feche o app, abra pelo ícone e tente de novo.";
  }
  if (name === "NotAllowedError") {
    return "O navegador não permitiu as notificações. Confira a permissão e tente de novo.";
  }
  if (name === "InvalidStateError") {
    return "O serviço de notificações ainda está iniciando. Tente de novo em alguns segundos.";
  }
  if (name === "AbortError") {
    return "O serviço de push não respondeu (AbortError). Feche o app, abra pelo ícone da Tela de Início e tente de novo.";
  }
  return `Não foi possível ativar os lembretes${name ? ` (${name})` : ""}.`;
}

export function EnableNotifications({
  variant = "profile",
}: {
  variant?: "profile" | "onboarding";
}) {
  const [status, setStatus] = useState<Status>("checking");
  const [ios, setIos] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function detect(): Promise<Status> {
      if (!isValidVapidPublicKey(PUBLIC_KEY)) return "unconfigured";
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        return "unsupported";
      }
      if (process.env.NODE_ENV !== "production") return "dev";
      if (Notification.permission === "denied") return "denied";

      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      return subscription && Notification.permission === "granted" ? "on" : "off";
    }

    detect()
      // Se não der para checar, oferece o botão: a ativação tenta de novo e explica o que falhou.
      .catch((): Status => "off")
      .then((next) => {
        if (cancelled) return;
        setStatus(next);
        setIos(isIOSDevice());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function enable() {
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }

        const registration = await activeRegistration();
        // Assinatura nova a cada ativação: evita endpoint herdado de outra conta.
        await (await registration.pushManager.getSubscription())?.unsubscribe();
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY!),
        });

        const result = await savePushSubscription(subscription.toJSON(), navigator.userAgent).catch(
          () => ({ ok: false as const, error: "Sem conexão com o servidor. Tente de novo." }),
        );
        if (!result.ok) {
          // Sem o registro no servidor, o aparelho ficaria "ativo" sem receber nada: desfaz também aqui.
          await subscription.unsubscribe().catch(() => false);
          toast.error(result.error);
          return;
        }

        setStatus("on");
        toast.success("Lembretes ativados");
      } catch (error) {
        toast.error(explainFailure(error));
      }
    });
  }

  function disable() {
    startTransition(async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await removePushSubscription(subscription.endpoint);
          await subscription.unsubscribe();
        }
        setStatus("off");
        toast.success("Lembretes desativados");
      } catch {
        toast.error("Não foi possível desativar os lembretes");
      }
    });
  }

  function sendTest() {
    startTransition(async () => {
      try {
        const result = await sendTestPush();
        if (result.error) toast.error(result.error);
        else toast.success("Notificação de teste enviada");
      } catch {
        toast.error("Não foi possível enviar o teste. Tente de novo.");
      }
    });
  }

  if (status === "checking") return null;

  const compact = variant === "onboarding";
  // No onboarding só vale mostrar o convite quando dá para ativar de fato.
  if (compact && status !== "off") return null;

  const Icon = status === "on" ? BellRing : status === "off" ? Bell : BellOff;

  const description: Record<Status, string> = {
    checking: "",
    on: "Tarefas pendentes às 9h, 12h, 15h, 18h e 21h, quando houver algo pendente. Aviso 15 min antes de tarefas com horário.",
    off: "Tarefas pendentes às 9h, 12h, 15h, 18h e 21h, quando houver algo pendente. Aviso 15 min antes de tarefas com horário.",
    denied: ios
      ? "Notificações bloqueadas. Para liberar: Ajustes do iPhone > Notificações > Routine."
      : "As notificações estão bloqueadas. Libere nas configurações do navegador para este site.",
    unsupported: ios
      ? "No iPhone, abra o Routine pelo ícone na Tela de Início, não pelo Safari. Precisa de iOS 16.4 ou mais recente."
      : "Este navegador não suporta notificações.",
    unconfigured:
      "A chave pública das notificações (NEXT_PUBLIC_VAPID_PUBLIC_KEY) está ausente ou não é uma chave VAPID válida. Confira na Vercel e faça o redeploy.",
    dev: "Os lembretes funcionam apenas no app publicado (não no modo de desenvolvimento).",
  };

  return (
    <Panel
      icon={Icon}
      tone={status === "on" ? "primary" : "muted"}
      title={status === "on" ? "Lembretes ativados" : "Lembretes de tarefas e hábitos"}
      description={description[status]}
    >
      {status === "off" ? (
        <Button className="w-full" onClick={enable} disabled={pending}>
          {pending ? "Ativando..." : "Ativar lembretes"}
        </Button>
      ) : null}

      {status === "on" ? (
        <div className={cn("flex gap-2", compact && "hidden")}>
          <Button variant="outline" className="flex-1" onClick={sendTest} disabled={pending}>
            Enviar teste
          </Button>
          <Button variant="ghost" className="text-muted-foreground" onClick={disable} disabled={pending}>
            Desativar
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}
