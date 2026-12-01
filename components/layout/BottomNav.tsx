"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, CalendarRange, ChartNoAxesCombined, User, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { QuickAddSheet } from "@/components/layout/QuickAddSheet";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** rotas que mantêm esta aba marcada (ex.: Análise e Revisão fazem parte da Evolução) */
  matches: (pathname: string) => boolean;
};

const startsWithAny = (prefixes: string[]) => (pathname: string) =>
  prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

const LEFT_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Evolução",
    icon: ChartNoAxesCombined,
    matches: (p) => p === "/" || startsWithAny(["/progress", "/review"])(p),
  },
  { href: "/today", label: "Hoje", icon: CalendarCheck, matches: startsWithAny(["/today"]) },
];

const RIGHT_ITEMS: NavItem[] = [
  {
    href: "/week",
    label: "Semana",
    icon: CalendarRange,
    matches: startsWithAny(["/week", "/day"]),
  },
  {
    href: "/financeiro",
    label: "Financeiro",
    icon: Wallet,
    matches: startsWithAny(["/financeiro"]),
  },
  { href: "/profile", label: "Perfil", icon: User, matches: startsWithAny(["/profile"]) },
];

/**
 * Barra flutuante de vidro: fica sobre o conteúdo, com o botão de adicionar no centro.
 * Veja docs/PLANO_V3.md (navegação) e docs/DESIGN.md.
 */
export function BottomNav({ today }: { today: string }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2"
    >
      <div className="glass mx-auto flex max-w-md items-stretch justify-between rounded-3xl border-white/50 px-1.5 py-1 dark:border-white/10">
        {LEFT_ITEMS.map((item) => (
          <NavLink key={item.href} item={item} active={item.matches(pathname)} />
        ))}
        <div className="flex flex-1 items-center justify-center">
          <QuickAddSheet today={today} />
        </div>
        {RIGHT_ITEMS.map((item) => (
          <NavLink key={item.href} item={item} active={item.matches(pathname)} />
        ))}
      </div>
    </nav>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { href, label, icon: Icon } = item;

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1 text-xs font-semibold transition-colors duration-200",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200",
          active && "bg-primary/15",
        )}
      >
        <Icon className="size-5" strokeWidth={active ? 2.5 : 2} aria-hidden />
      </span>
      {label}
    </Link>
  );
}
