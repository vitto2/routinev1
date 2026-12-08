import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createEngine } from "@/lib/offline/engine";
import {
  RejectedError,
  keyFor,
  parseStored,
  serialize,
  upsertEntry,
  type PendingEntry,
  type PendingInput,
  type PendingMap,
} from "@/lib/offline/queue";

const item = (inventoryId: string, code: string, present = true): PendingInput => ({
  kind: "inventory-item",
  inventoryId,
  code,
  format: "CODE_128",
  scannedAt: "2026-12-08T10:30:00.000Z",
  present,
});

function setup(options: { online?: boolean } = {}) {
  let map: PendingMap = {};
  let online = options.online ?? true;
  let clock = 1000;
  const sent: PendingEntry[] = [];
  const failed: unknown[] = [];
  let behavior: (entry: PendingEntry) => Promise<unknown> = async () => ({ ok: true });

  const engine = createEngine({
    store: {
      get: () => map,
      set: (next: PendingMap) => {
        map = next;
      },
    },
    isOnline: () => online,
    now: () => clock++,
    send: async (entry) => {
      sent.push(entry);
      return behavior(entry);
    },
    onFailed: (_entry, error) => failed.push(error),
  });

  return {
    engine,
    sent,
    failed,
    store: () => map,
    setOnline: (value: boolean) => {
      online = value;
    },
    setBehavior: (fn: typeof behavior) => {
      behavior = fn;
    },
  };
}

describe("fila de inventário: chaves", () => {
  it("o mesmo código no mesmo inventário é uma só alteração (a última vence)", () => {
    assert.equal(keyFor(item("inv-1", "AAA111")), keyFor(item("inv-1", "AAA111", false)));
  });

  it("o mesmo código em inventários diferentes não se mistura", () => {
    assert.notEqual(keyFor(item("inv-1", "AAA111")), keyFor(item("inv-2", "AAA111")));
  });
});

describe("fila de inventário: envio", () => {
  it("sem internet, o código fica guardado; ao voltar a conexão, é enviado", async () => {
    const ctx = setup({ online: false });
    const outcome = await ctx.engine.submit(item("inv-1", "AAA111"));

    assert.equal(outcome.status, "queued");
    assert.equal(ctx.sent.length, 0);
    assert.equal(Object.keys(ctx.store()).length, 1);

    ctx.setOnline(true);
    const summary = await ctx.engine.flush();

    assert.equal(summary.sent, 1);
    assert.equal(ctx.sent[0].kind, "inventory-item");
    assert.deepEqual(ctx.store(), {});
  });

  it("com internet, o código é enviado na hora", async () => {
    const ctx = setup();
    const outcome = await ctx.engine.submit(item("inv-1", "AAA111"));

    assert.equal(outcome.status, "saved");
    assert.equal(ctx.sent.length, 1);
    assert.deepEqual(ctx.store(), {});
  });

  it("queda de conexão no meio do envio mantém os códigos que faltaram", async () => {
    const ctx = setup({ online: false });
    await ctx.engine.submit(item("inv-1", "AAA111"));
    await ctx.engine.submit(item("inv-1", "BBB222"));
    ctx.setOnline(true);

    ctx.setBehavior(async () => {
      throw new TypeError("Failed to fetch");
    });
    const summary = await ctx.engine.flush();

    assert.equal(summary.offline, true);
    assert.equal(Object.keys(ctx.store()).length, 2);
    assert.equal(ctx.failed.length, 0);
  });

  it("inventário encerrado: o servidor recusa e o código é descartado com o motivo", async () => {
    const ctx = setup();
    ctx.setBehavior(async () => {
      throw new RejectedError("Inventário encerrado. Reabra para editar.");
    });

    const outcome = await ctx.engine.submit(item("inv-1", "AAA111"));

    assert.equal(outcome.status, "failed");
    assert.equal(ctx.failed.length, 1);
    assert.deepEqual(ctx.store(), {});
  });
});

describe("fila de inventário: armazenamento", () => {
  it("os itens de inventário sobrevivem ao salvar e ler de novo", () => {
    const map = upsertEntry({}, item("inv-1", "AAA111"), 7);
    assert.deepEqual(parseStored(serialize(map)), map);
  });

  it("descarta item de inventário sem o id do inventário", () => {
    const valid = upsertEntry({}, item("inv-1", "AAA111"), 1);
    const raw = JSON.parse(serialize(valid)) as Record<string, Record<string, unknown>>;
    const key = Object.keys(raw)[0];
    delete raw[key].inventoryId;
    assert.deepEqual(parseStored(JSON.stringify(raw)), {});
  });
});
