import type {
  BankAccountKind,
  BankIgnoredReason,
  FinanceKind,
  FinancePaymentMethod,
} from "@/types/database.types";

/** Parcelamento como o Pluggy informa, quando informa (o Open Finance costuma não trazer). */
export type PluggyInstallments =
  | { installmentNumber?: number | null; totalInstallments?: number | null }
  | null
  | undefined;

/** Centavos a partir do decimal do Pluggy (12.5 -> 1250). O sentido (entrada ou saída) vem do sinal, não daqui. */
export function amountToCents(amount: number): number {
  return Math.round(Math.abs(amount) * 100);
}

/**
 * Data de calendário (AAAA-MM-DD) a partir do valor do Pluggy.
 * Valor à meia-noite UTC já é a data da compra: convertê-lo para o fuso do usuário jogaria a compra no dia anterior.
 */
export function calendarDate(value: string, timeZone: string): string {
  const pure = /^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.0+)?Z)?$/.exec(value.trim());
  if (pure) return pure[1];
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

/** Texto para regras e comparações: minúsculas, sem acento e com espaços simples. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Pagamento de fatura saindo da conta corrente. Não é despesa: as compras do cartão já contam. */
export function isCardPaymentText(text: string): boolean {
  const t = normalizeText(text);
  return /\b(pagamento|pagto|pgto)\b/.test(t) && /\b(fatura|cartao)\b/.test(t);
}

export function paymentMethodFor(accountKind: BankAccountKind, text: string): FinancePaymentMethod {
  if (accountKind === "credit") return "credit";
  const t = normalizeText(text);
  if (/\bpix\b/.test(t)) return "pix";
  if (/\bboleto\b/.test(t)) return "boleto";
  if (/\bdebito\b/.test(t)) return "debit";
  if (/\b(ted|doc|transferencia)\b/.test(t)) return "transfer";
  return "other";
}

/** Palpites a partir do texto. A revisão permite trocar: o app não decide categoria sozinho. */
const EXPENSE_RULES: [RegExp, string][] = [
  [/ifood|rappi|restaurante|lanchonete|padaria|mercado|supermercado|atacadao|hortifruti|acougue|pizzaria|burger|cafeteria/, "food"],
  [/uber|99 ?app|cabify|posto|combustivel|estacionamento|pedagio|metro\b|onibus|bilhete unico/, "transport"],
  [/aluguel|condominio|imobiliaria/, "housing"],
  [/netflix|spotify|youtube|disney|prime video|icloud|apple\.com|google one|chatgpt|openai|assinatura/, "subscriptions"],
  [/farmacia|drogaria|hospital|clinica|laboratorio|unimed|dentista/, "health"],
  [/cinema|ingresso|steam|playstation|xbox|\bbar\b|\bshow\b/, "leisure"],
  [/amazon|mercado ?livre|shopee|magalu|shein|renner|\bc&a\b|\bzara\b|\bloja\b/, "shopping"],
  [/escola|faculdade|curso|udemy|alura|livraria/, "education"],
  [/enel|sabesp|comgas|\bvivo\b|\bclaro\b|\btim\b|\bnet\b|internet|telefonia|energia|\bagua\b|seguro/, "bills"],
];

const INCOME_RULES: [RegExp, string][] = [
  [/salario|folha de pagamento/, "salary"],
  [/freela|freelance|honorario/, "freelance"],
  [/\bvendas?\b/, "sales"],
  [/rendimento|dividendo|juros|cdb|tesouro/, "investments"],
];

export function suggestCategory(kind: FinanceKind, text: string): string {
  const t = normalizeText(text);
  const rules = kind === "income" ? INCOME_RULES : EXPENSE_RULES;
  const hit = rules.find(([pattern]) => pattern.test(t));
  if (hit) return hit[1];
  return kind === "income" ? "other_income" : "other";
}

export function installmentLabel(meta: PluggyInstallments): string | null {
  const current = meta?.installmentNumber;
  const total = meta?.totalInstallments;
  if (!current || !total || total < 2) return null;
  return `Parcela ${current} de ${total}`;
}

export type Classification = {
  accountKind: BankAccountKind;
  kind: FinanceKind;
  amountCents: number;
  status: "new" | "ignored";
  ignoredReason: BankIgnoredReason | null;
  category: string;
  paymentMethod: FinancePaymentMethod;
  installmentLabel: string | null;
};

/**
 * Classifica uma transação LIQUIDADA de uma conta (BANK ou CREDIT).
 * Cartão: valor positivo é compra (saída); negativo é pagamento da fatura ou estorno, e fica ignorado.
 * Conta corrente: valor negativo sai, positivo entra; pagamento de fatura fica ignorado.
 * Valor zero não entra. A direção vem do sinal porque a documentação do Pluggy não é consistente para cartões.
 */
export function classifyTransaction(input: {
  accountType: string;
  amount: number;
  description: string;
  installments?: PluggyInstallments;
}): Classification | null {
  if (!Number.isFinite(input.amount) || input.amount === 0) return null;
  const amountCents = amountToCents(input.amount);
  const accountKind: BankAccountKind = input.accountType === "CREDIT" ? "credit" : "checking";
  const paymentMethod = paymentMethodFor(accountKind, input.description);

  if (accountKind === "credit" && input.amount < 0) {
    return {
      accountKind,
      kind: "income",
      amountCents,
      status: "ignored",
      ignoredReason: "card_credit",
      category: "other_income",
      paymentMethod,
      installmentLabel: null,
    };
  }

  const kind: FinanceKind = accountKind === "credit" || input.amount < 0 ? "expense" : "income";
  const cardPayment = accountKind === "checking" && kind === "expense" && isCardPaymentText(input.description);
  return {
    accountKind,
    kind,
    amountCents,
    status: cardPayment ? "ignored" : "new",
    ignoredReason: cardPayment ? "card_payment" : null,
    category: suggestCategory(kind, input.description),
    paymentMethod,
    installmentLabel: installmentLabel(input.installments),
  };
}
