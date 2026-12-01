import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 py-12">
      <div aria-hidden className="aurora" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image
            src="/icons/icon-192.png"
            alt=""
            width={72}
            height={72}
            priority
            className="mb-4 rounded-xl shadow-lg shadow-primary/30"
          />
          <h1 className="font-display text-3xl font-bold tracking-tight">Routine</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Seu painel de consistência diária
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
