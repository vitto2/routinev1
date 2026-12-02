import { BottomNav } from "@/components/layout/BottomNav";
import { OfflineStatus } from "@/components/offline/OfflineStatus";

export function AppShell({
  children,
  today,
}: {
  children: React.ReactNode;
  today: string;
}) {
  return (
    <div className="flex min-h-svh flex-col">
      {/* Luz de fundo: o vidro desfoca e reflete isto. Fica fixa, atrás de todo o conteúdo. */}
      <div aria-hidden className="aurora" />
      <OfflineStatus />
      <main className="no-x-scroll mx-auto w-full max-w-md flex-1 px-4 pb-44 pt-6">
        {children}
      </main>
      <BottomNav today={today} />
    </div>
  );
}
