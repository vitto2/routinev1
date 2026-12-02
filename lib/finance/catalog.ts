import {
  ArrowRightLeft,
  Banknote,
  BriefcaseBusiness,
  Car,
  CreditCard,
  Ellipsis,
  FileText,
  GraduationCap,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  PiggyBank,
  QrCode,
  Receipt,
  Repeat,
  ShoppingBag,
  Store,
  Ticket,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { IconBadgeTone } from "@/components/ui/icon-badge";
import type { FinanceKind, FinancePaymentMethod } from "@/types/database.types";

/** Categorias e formas de pagamento do Financeiro. A lista fica no código: poucas, fixas e bonitas. */

export type CategoryDef = { key: string; label: string; icon: LucideIcon; tone: IconBadgeTone };
export type PaymentDef = { key: FinancePaymentMethod; label: string; icon: LucideIcon; tone: IconBadgeTone };

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { key: "food", label: "Alimentação", icon: Utensils, tone: "warning" },
  { key: "transport", label: "Transporte", icon: Car, tone: "primary" },
  { key: "housing", label: "Moradia", icon: House, tone: "primary" },
  { key: "bills", label: "Serviços", icon: Receipt, tone: "muted" },
  { key: "health", label: "Saúde", icon: HeartPulse, tone: "danger" },
  { key: "leisure", label: "Lazer", icon: Ticket, tone: "success" },
  { key: "shopping", label: "Compras", icon: ShoppingBag, tone: "primary" },
  { key: "subscriptions", label: "Assinaturas", icon: Repeat, tone: "muted" },
  { key: "education", label: "Educação", icon: GraduationCap, tone: "success" },
  { key: "other", label: "Outros", icon: Ellipsis, tone: "muted" },
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  { key: "salary", label: "Salário", icon: BriefcaseBusiness, tone: "success" },
  { key: "freelance", label: "Freelance", icon: Laptop, tone: "primary" },
  { key: "sales", label: "Vendas", icon: Store, tone: "warning" },
  { key: "investments", label: "Investimentos", icon: PiggyBank, tone: "success" },
  { key: "other_income", label: "Outros", icon: Ellipsis, tone: "muted" },
];

export const PAYMENT_METHODS: PaymentDef[] = [
  { key: "pix", label: "Pix", icon: QrCode, tone: "success" },
  { key: "credit", label: "Crédito", icon: CreditCard, tone: "primary" },
  { key: "debit", label: "Débito", icon: Landmark, tone: "primary" },
  { key: "cash", label: "Dinheiro", icon: Banknote, tone: "warning" },
  { key: "boleto", label: "Boleto", icon: FileText, tone: "muted" },
  { key: "transfer", label: "Transferência", icon: ArrowRightLeft, tone: "primary" },
  { key: "other", label: "Outro", icon: Ellipsis, tone: "muted" },
];

export const EXPENSE_CATEGORY_KEYS = EXPENSE_CATEGORIES.map((c) => c.key);
export const INCOME_CATEGORY_KEYS = INCOME_CATEGORIES.map((c) => c.key);
export const PAYMENT_KEYS = PAYMENT_METHODS.map((p) => p.key);

export function categoriesFor(kind: FinanceKind): CategoryDef[] {
  return kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

/** Categoria pelo código; um código desconhecido vira "Outros", sem quebrar a tela. */
export function findCategory(key: string): CategoryDef {
  return (
    [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].find((c) => c.key === key) ?? {
      key,
      label: "Outros",
      icon: Ellipsis,
      tone: "muted",
    }
  );
}

export function findPayment(key: string): PaymentDef {
  return PAYMENT_METHODS.find((p) => p.key === key) ?? PAYMENT_METHODS[PAYMENT_METHODS.length - 1];
}

/** Cor de barra por tom (gráficos). Mesma família dos ícones, para o gráfico e a lista baterem. */
export const TONE_BAR: Record<IconBadgeTone, string> = {
  primary: "bg-primary",
  muted: "bg-muted-foreground/50",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  solid: "bg-primary",
};
