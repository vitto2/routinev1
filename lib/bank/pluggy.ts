import { z, ZodError } from "zod";

/**
 * Cliente da API do Pluggy (uso pessoal, via Meu Pluggy). Não guarda nada: recebe as credenciais de quem chama.
 * A chave de acesso dura 2 horas; o cliente guarda uma e renova antes de vencer.
 * Referência: docs/PLANO_BANCO.md (seção Fatos).
 */
export const PLUGGY_API_URL = "https://api.pluggy.ai";

const KEY_LIFETIME_MS = 110 * 60 * 1000;
const TIMEOUT_MS = 20_000;
const MAX_PAGES = 200;

export type PluggyCredentials = { clientId: string; clientSecret: string };
export type PluggyFetch = (url: string, init?: RequestInit) => Promise<Response>;

export class PluggyError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.name = "PluggyError";
    this.status = status;
    this.code = code;
  }
}

const authSchema = z.object({ apiKey: z.string().min(1) });

const connectTokenSchema = z.object({ accessToken: z.string().min(1) });

const itemSchema = z.object({
  id: z.string(),
  status: z.string(),
  executionStatus: z.string().nullish(),
  lastUpdatedAt: z.string().nullish(),
  consentExpiresAt: z.string().nullish(),
  clientUserId: z.string().nullish(),
});

const accountSchema = z.object({
  id: z.string(),
  type: z.string(),
  subtype: z.string().nullish(),
  name: z.string().nullish(),
});

const accountsPageSchema = z.object({
  results: z.array(accountSchema),
  totalPages: z.number().nullish(),
});

const transactionSchema = z.object({
  id: z.string(),
  description: z.string().nullish(),
  amount: z.number(),
  date: z.string(),
  status: z.string(),
  creditCardMetadata: z
    .object({
      installmentNumber: z.number().nullish(),
      totalInstallments: z.number().nullish(),
    })
    .nullish(),
});

const transactionsPageSchema = z.object({
  results: z.array(transactionSchema),
  next: z.string().nullish(),
});

export type PluggyItem = z.infer<typeof itemSchema>;
export type PluggyAccount = z.infer<typeof accountSchema>;
export type PluggyTransactionRaw = z.infer<typeof transactionSchema>;

function requestInit(init: { method: "GET" | "POST"; body?: string }, key: string): RequestInit {
  const headers: Record<string, string> = { "X-API-KEY": key };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return { method: init.method, headers, body: init.body };
}

export function createPluggyClient(options: {
  credentials: PluggyCredentials;
  fetch?: PluggyFetch;
  baseUrl?: string;
  now?: () => number;
}) {
  const send: PluggyFetch = options.fetch ?? ((url, init) => fetch(url, init));
  const baseUrl = options.baseUrl ?? PLUGGY_API_URL;
  const now = options.now ?? Date.now;
  let cachedKey: { value: string; until: number } | null = null;

  async function call(path: string, init: RequestInit): Promise<unknown> {
    const response = await send(`${baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const info = (body && typeof body === "object" ? body : {}) as { code?: unknown; message?: unknown };
      const message = typeof info.message === "string" ? info.message : `HTTP ${response.status}`;
      const code = typeof info.code === "string" ? info.code : null;
      throw new PluggyError(message, response.status, code);
    }
    return body;
  }

  async function apiKey(force = false): Promise<string> {
    if (!force && cachedKey && now() < cachedKey.until) return cachedKey.value;
    const body = await call("/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientId: options.credentials.clientId,
        clientSecret: options.credentials.clientSecret,
      }),
    });
    const { apiKey: value } = authSchema.parse(body);
    cachedKey = { value, until: now() + KEY_LIFETIME_MS };
    return value;
  }

  /**
   * Chamada autenticada. Se a chave de acesso tiver vencido antes do previsto (401), renova uma vez e tenta de novo.
   * Repetir um POST de token não cria nada no Pluggy, então a nova tentativa é segura.
   */
  async function authorized(path: string, init: { method: "GET" | "POST"; body?: string }): Promise<unknown> {
    const first = await apiKey();
    try {
      return await call(path, requestInit(init, first));
    } catch (error) {
      if (!(error instanceof PluggyError) || error.status !== 401) throw error;
      return call(path, requestInit(init, await apiKey(true)));
    }
  }

  async function get(path: string): Promise<unknown> {
    return authorized(path, { method: "GET" });
  }

  /** Token para abrir o widget do Pluggy. O token tem acesso restrito: serve para conectar uma conta, nada além disso. */
  async function createConnectToken(options: { clientUserId: string }): Promise<string> {
    const body = await authorized("/connect_token", { method: "POST", body: JSON.stringify({ options }) });
    return connectTokenSchema.parse(body).accessToken;
  }

  async function getItem(itemId: string): Promise<PluggyItem> {
    return itemSchema.parse(await get(`/items/${encodeURIComponent(itemId)}`));
  }

  async function listAccounts(itemId: string): Promise<PluggyAccount[]> {
    const accounts: PluggyAccount[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const query = new URLSearchParams({ itemId, page: String(page), pageSize: "500" });
      const parsed = accountsPageSchema.parse(await get(`/accounts?${query.toString()}`));
      accounts.push(...parsed.results);
      if (!parsed.totalPages || page >= parsed.totalPages) break;
    }
    return accounts;
  }

  async function listTransactions(
    accountId: string,
    range: { dateFrom: string; dateTo: string },
  ): Promise<PluggyTransactionRaw[]> {
    const transactions: PluggyTransactionRaw[] = [];
    const first = new URLSearchParams({ accountId, dateFrom: range.dateFrom, dateTo: range.dateTo });
    let path: string | null = `/v2/transactions?${first.toString()}`;
    for (let page = 0; path && page < MAX_PAGES; page++) {
      const parsed = transactionsPageSchema.parse(await get(path));
      transactions.push(...parsed.results);
      // "next" já vem pronto como query string: vai anexado como está ao caminho do endpoint
      path = parsed.next ? `/v2/transactions${parsed.next.startsWith("?") ? "" : "?"}${parsed.next}` : null;
    }
    return transactions;
  }

  return { getItem, listAccounts, listTransactions, createConnectToken };
}

/**
 * Confere se a conexão pode ser ligada a este usuário. O widget deste app envia o ID do usuário ao criar o item;
 * item sem ID (criado fora do app) continua aceito pelo caminho de colar o ID.
 */
export function itemBelongsTo(item: Pick<PluggyItem, "clientUserId">, userId: string): boolean {
  return !item.clientUserId || item.clientUserId === userId;
}

/** Mensagem curta, em português, para mostrar na tela. Nunca mostra credenciais. */
export function describePluggyError(error: unknown): string {
  if (error instanceof PluggyError) {
    if (error.code === "CLIENT_SECRET_EXPIRED") {
      return "A chave do Pluggy expirou. Gere um novo Client Secret no dashboard e atualize PLUGGY_CLIENT_SECRET na Vercel.";
    }
    if (error.status === 401) return "O Pluggy recusou as credenciais. Confira PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET.";
    if (error.status === 403) return "O Pluggy bloqueou esta consulta para a sua conta. Confira o plano no dashboard.";
    if (error.status === 404) return "O Pluggy não encontrou esta conexão. Confira o ID da conexão.";
    return "O Pluggy não respondeu como esperado. Tente sincronizar de novo em instantes.";
  }
  if (error instanceof ZodError) {
    return "O Pluggy respondeu em um formato inesperado. Vale ajustar a integração.";
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    return "O Pluggy demorou demais para responder. Tente de novo.";
  }
  return "Não foi possível sincronizar agora. Tente de novo.";
}
