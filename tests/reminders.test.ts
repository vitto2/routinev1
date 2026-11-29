import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { runReminders, type ReminderDeps } from "@/lib/notifications/reminders";
import type { PushPayload, PushResult, StoredSubscription } from "@/lib/push";

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type QueryResult = { data: unknown; error: { message: string } | null; count?: number };

/**
 * Banco falso com o formato do supabase-js que o cron usa (select, filtros, order, update, delete).
 * `missingColumns` simula uma migration que ainda não foi rodada.
 */
function fakeDb(tables: Tables, missingColumns: string[] = []) {
  type Order = { col: string; ascending: boolean; nullsFirst: boolean };

  class Query {
    private filters: Array<(r: Row) => boolean> = [];
    private orders: Order[] = [];
    private mode: "select" | "update" | "delete" = "select";
    private patch: Row = {};
    private selected = "";
    private head = false;

    constructor(private readonly table: string) {}

    select(columns: string, options?: { head?: boolean }) {
      this.selected = columns;
      this.head = Boolean(options?.head);
      return this;
    }
    eq(col: string, value: unknown) {
      this.filters.push((r) => r[col] === value);
      return this;
    }
    in(col: string, values: unknown[]) {
      this.filters.push((r) => values.includes(r[col]));
      return this;
    }
    is(col: string, value: null) {
      this.filters.push((r) => (r[col] ?? null) === value);
      return this;
    }
    not(col: string, _operator: "is", value: null) {
      this.filters.push((r) => (r[col] ?? null) !== value);
      return this;
    }
    gte(col: string, value: string) {
      this.filters.push((r) => String(r[col]) >= value);
      return this;
    }
    lte(col: string, value: string) {
      this.filters.push((r) => String(r[col]) <= value);
      return this;
    }
    order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
      this.orders.push({
        col,
        ascending: options?.ascending ?? true,
        nullsFirst: options?.nullsFirst ?? false,
      });
      return this;
    }
    update(patch: Row) {
      this.mode = "update";
      this.patch = patch;
      return this;
    }
    delete() {
      this.mode = "delete";
      return this;
    }

    then<T>(onfulfilled: (value: QueryResult) => T): Promise<T> {
      return this.run().then(onfulfilled);
    }

    private run(): Promise<QueryResult> {
      const missing = missingColumns.find(
        (column) => this.selected.includes(column) || column in this.patch,
      );
      if (missing) {
        return Promise.resolve({ data: null, error: { message: `column ${this.table}.${missing} does not exist` } });
      }

      const all = tables[this.table] ?? [];
      const matched = all.filter((row) => this.filters.every((keep) => keep(row)));

      if (this.mode === "update") {
        for (const row of matched) Object.assign(row, this.patch);
        return Promise.resolve({ data: null, error: null });
      }
      if (this.mode === "delete") {
        tables[this.table] = all.filter((row) => !matched.includes(row));
        return Promise.resolve({ data: null, error: null });
      }
      if (this.head) return Promise.resolve({ data: null, error: null, count: matched.length });

      const sorted = [...matched].sort(compareBy(this.orders));
      return Promise.resolve({ data: sorted.map((row) => ({ ...row })), error: null });
    }
  }

  return { from: (table: string) => new Query(table) };
}

/** Ordenação por uma ou mais colunas; nulos vão para o fim, salvo `nullsFirst`. */
function compareBy(orders: Array<{ col: string; ascending: boolean; nullsFirst: boolean }>) {
  return (a: Row, b: Row) => {
    for (const { col, ascending, nullsFirst } of orders) {
      const x = a[col] ?? null;
      const y = b[col] ?? null;
      if (x === y) continue;
      if (x === null) return nullsFirst ? -1 : 1;
      if (y === null) return nullsFirst ? 1 : -1;
      const cmp = String(x) < String(y) ? -1 : 1;
      return ascending ? cmp : -cmp;
    }
    return 0;
  };
}

/** Envio falso: guarda o que sairia para cada aparelho. */
function recorder() {
  const sent: Array<{ endpoint: string; payload: PushPayload }> = [];
  const send = async (sub: StoredSubscription, payload: PushPayload): Promise<PushResult> => {
    sent.push({ endpoint: sub.endpoint, payload });
    return { status: "ok" };
  };
  return { sent, send };
}

/** Terça-feira, 1 de dezembro de 2026 em São Paulo (UTC-3, sem horário de verão). */
function baseTables(): Tables {
  return {
    push_subscriptions: [
      { user_id: "u1", endpoint: "https://push.example/u1", p256dh: "k", auth: "a" },
    ],
    profiles: [{ id: "u1", timezone: "America/Sao_Paulo", last_nudge_key: null, last_review_date: null }],
    tasks: [
      { id: "t1", user_id: "u1", title: "Pagar conta", due_date: "2026-12-01", due_time: null, completed: false, reminded_at: null },
      { id: "t2", user_id: "u1", title: "Relatório", due_date: "2026-11-27", due_time: null, completed: false, reminded_at: null },
      { id: "t3", user_id: "u1", title: "Amanhã", due_date: "2026-12-02", due_time: null, completed: false, reminded_at: null },
      { id: "t4", user_id: "u1", title: "Já feita", due_date: "2026-12-01", due_time: null, completed: true, reminded_at: null },
    ],
    habits: [
      {
        id: "h1",
        user_id: "u1",
        name: "Beber água",
        active: true,
        reminder_time: null,
        last_reminded_date: null,
        habit_schedules: [
          {
            schedule_type: "daily",
            start_date: "2026-11-01",
            end_date: null,
            weekdays: null,
            frequency_target: null,
            interval_days: null,
            specific_date: null,
          },
        ],
      },
    ],
    habit_logs: [],
  };
}

const at = (iso: string) => new Date(iso);

describe("cron de lembretes (banco e envio falsos)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it("manda um aviso por horário (12h, 15h, 18h, 21h e 9h), sem repetir, com os nomes das pendências", async () => {
    const tables = baseTables();
    const { sent, send } = recorder();
    const deps: ReminderDeps = { db: fakeDb(tables) as unknown as ReminderDeps["db"], send };
    const run = (iso: string) => runReminders(at(iso), deps);

    // 12:02 em São Paulo
    let summary = await run("2026-12-01T15:02:00Z");
    assert.equal(summary.nudges, 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].endpoint, "https://push.example/u1");
    assert.equal(sent[0].payload.title, "Tarefas pendentes");
    assert.equal(sent[0].payload.body, "Atrasadas: Relatório. Hoje: Pagar conta.");
    assert.equal(sent[0].payload.tag, "routine-pending-2026-12-01@12");
    assert.equal(sent[0].payload.url, "/today");

    // 12:07: mesmo horário, nada novo
    summary = await run("2026-12-01T15:07:00Z");
    assert.equal(summary.nudges, 0);
    assert.equal(sent.length, 1);

    // 15:01
    await run("2026-12-01T18:01:00Z");
    assert.equal(sent.length, 2);
    assert.equal(sent[1].payload.title, "Tarefas pendentes");

    // 18:00: passa a ser "Não esqueça de hoje"
    await run("2026-12-01T21:00:00Z");
    assert.equal(sent.length, 3);
    assert.equal(sent[2].payload.title, "Não esqueça de hoje");

    // 21:02 (ainda dia 1 em São Paulo)
    await run("2026-12-02T00:02:00Z");
    assert.equal(sent.length, 4);
    assert.equal(sent[3].payload.title, "Não esqueça de hoje");
    assert.equal(sent[3].payload.tag, "routine-pending-2026-12-01@21");

    // 08:59 do dia 2: ainda não é hora do primeiro aviso
    await run("2026-12-02T11:59:00Z");
    assert.equal(sent.length, 4);

    // 09:02 do dia 2: resumo com o hábito, as atrasadas e as de hoje
    await run("2026-12-02T12:02:00Z");
    assert.equal(sent.length, 5);
    assert.equal(sent[4].payload.title, "Seu dia no Routine");
    assert.equal(sent[4].payload.body, "1 hábito pendente. Atrasadas: Relatório, Pagar conta. Hoje: Amanhã.");
    assert.equal(tables.profiles[0].last_nudge_key, "2026-12-02@09");
  });

  it("sem a migration 0005 os avisos de tarefas ficam desligados, sem spam e sem derrubar o cron", async () => {
    const warn = mock.method(console, "warn", () => {});
    const { sent, send } = recorder();
    const db = fakeDb(baseTables(), ["last_nudge_key"]) as unknown as ReminderDeps["db"];

    const summary = await runReminders(at("2026-12-01T15:02:00Z"), { db, send });

    assert.equal(summary.nudges, 0);
    assert.equal(sent.length, 0);
    assert.equal(summary.failedUsers, 0);
    assert.equal(warn.mock.callCount(), 1);
  });

  it("um usuário com erro (fuso inválido) não impede o aviso dos outros", async () => {
    const error = mock.method(console, "error", () => {});
    const tables = baseTables();
    tables.push_subscriptions.unshift({ user_id: "u2", endpoint: "https://push.example/u2", p256dh: "k", auth: "a" });
    tables.profiles.unshift({ id: "u2", timezone: "Mars/Olympus", last_nudge_key: null, last_review_date: null });
    const { sent, send } = recorder();

    const summary = await runReminders(at("2026-12-01T15:02:00Z"), {
      db: fakeDb(tables) as unknown as ReminderDeps["db"],
      send,
    });

    assert.equal(summary.users, 2);
    assert.equal(summary.failedUsers, 1);
    assert.equal(summary.nudges, 1);
    assert.deepEqual(sent.map((m) => m.endpoint), ["https://push.example/u1"]);
    assert.equal(error.mock.callCount(), 1);
  });
});
