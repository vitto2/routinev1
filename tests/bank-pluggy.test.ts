import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPluggyClient, describePluggyError, itemBelongsTo, PluggyError, type PluggyFetch } from "@/lib/bank/pluggy";
import { bankItemSchema } from "@/lib/validation/bank";

const ROOT = "https://api.pluggy.ai";
const credentials = { clientId: "id-teste", clientSecret: "segredo-teste" };

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };
type Reply = { status: number; body: unknown };

/** Fetch falso: anota cada chamada e responde pela rota. */
function fakeFetch(route: (call: Call) => Reply) {
  const calls: Call[] = [];
  const send: PluggyFetch = async (url, init) => {
    const call: Call = {
      url,
      method: init?.method ?? "GET",
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    calls.push(call);
    const reply = route(call);
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  };
  return { send, calls };
}

describe("cliente do Pluggy", () => {
  it("autentica e reusa a chave de acesso enquanto ela vale", async () => {
    let clock = 0;
    const { send, calls } = fakeFetch((call) =>
      call.url.endsWith("/auth") ? { status: 200, body: { apiKey: "CHAVE-1" } } : { status: 200, body: { id: "item", status: "UPDATED" } },
    );
    const client = createPluggyClient({ credentials, fetch: send, now: () => clock });
    await client.getItem("item");
    clock = 60 * 60 * 1000;
    await client.getItem("item");

    const auths = calls.filter((call) => call.url === `${ROOT}/auth`);
    assert.equal(auths.length, 1);
    assert.deepEqual(JSON.parse(auths[0].body ?? "{}"), { clientId: "id-teste", clientSecret: "segredo-teste" });
    const itemCalls = calls.filter((call) => call.url.startsWith(`${ROOT}/items/`));
    assert.equal(itemCalls.length, 2);
    assert.ok(itemCalls.every((call) => call.headers["X-API-KEY"] === "CHAVE-1"));
  });

  it("renova a chave uma vez quando a resposta é 401 e tenta de novo", async () => {
    let authCount = 0;
    const { send } = fakeFetch((call) => {
      if (call.url.endsWith("/auth")) {
        authCount++;
        return { status: 200, body: { apiKey: `CHAVE-${authCount}` } };
      }
      if (call.headers["X-API-KEY"] === "CHAVE-1") return { status: 401, body: { code: 401, message: "expirada" } };
      return { status: 200, body: { id: "item", status: "UPDATED" } };
    });
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    const item = await client.getItem("item");
    assert.equal(item.status, "UPDATED");
    assert.equal(authCount, 2);
  });

  it("percorre as páginas de transações pelo cursor 'next', sem reenviar o next como after", async () => {
    const { send, calls } = fakeFetch((call) => {
      if (call.url.endsWith("/auth")) return { status: 200, body: { apiKey: "K" } };
      if (call.url === `${ROOT}/v2/transactions?accountId=acc&dateFrom=2026-10-05&dateTo=2026-12-04`) {
        return {
          status: 200,
          body: {
            results: [{ id: "t1", amount: -10, date: "2026-11-01", status: "POSTED", description: "A" }],
            next: "?after=cursor1",
          },
        };
      }
      if (call.url === `${ROOT}/v2/transactions?after=cursor1`) {
        return {
          status: 200,
          body: { results: [{ id: "t2", amount: -20, date: "2026-11-02", status: "POSTED", description: "B" }], next: null },
        };
      }
      return { status: 500, body: { message: `rota inesperada: ${call.url}` } };
    });
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    const list = await client.listTransactions("acc", { dateFrom: "2026-10-05", dateTo: "2026-12-04" });
    assert.deepEqual(
      list.map((tx) => tx.id),
      ["t1", "t2"],
    );
    assert.equal(calls.filter((call) => call.url.includes("/v2/transactions")).length, 2);
  });

  it("lista contas em páginas de 500 e para quando chega à última", async () => {
    const { send, calls } = fakeFetch((call) => {
      if (call.url.endsWith("/auth")) return { status: 200, body: { apiKey: "K" } };
      if (call.url.includes("page=1")) {
        return { status: 200, body: { totalPages: 2, results: [{ id: "c1", type: "BANK" }] } };
      }
      return { status: 200, body: { totalPages: 2, results: [{ id: "c2", type: "CREDIT" }] } };
    });
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    const accounts = await client.listAccounts("item-1");
    assert.deepEqual(
      accounts.map((account) => account.id),
      ["c1", "c2"],
    );
    const accountCalls = calls.filter((call) => call.url.includes("/accounts?"));
    assert.equal(accountCalls.length, 2);
    assert.ok(accountCalls.every((call) => call.url.includes("pageSize=500") && call.url.includes("itemId=item-1")));
  });

  it("erro de credencial vira PluggyError com código, e a mensagem para a tela não repete o segredo", async () => {
    const { send } = fakeFetch((call) =>
      call.url.endsWith("/auth")
        ? { status: 401, body: { code: "CLIENT_SECRET_EXPIRED", message: "segredo-teste expirou" } }
        : { status: 200, body: {} },
    );
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    await assert.rejects(
      () => client.getItem("item"),
      (error: unknown) => {
        assert.ok(error instanceof PluggyError);
        assert.equal(error.code, "CLIENT_SECRET_EXPIRED");
        const message = describePluggyError(error);
        assert.match(message, /Client Secret/);
        assert.equal(message.includes("segredo-teste"), false);
        return true;
      },
    );
  });

  it("cria o token do widget com o ID do usuário e devolve só o accessToken", async () => {
    const { send, calls } = fakeFetch((call) => {
      if (call.url.endsWith("/auth")) return { status: 200, body: { apiKey: "CHAVE" } };
      if (call.url === `${ROOT}/connect_token`) return { status: 200, body: { accessToken: "TOKEN-WIDGET" } };
      return { status: 500, body: { message: `rota inesperada: ${call.url}` } };
    });
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    const token = await client.createConnectToken({ clientUserId: "usuario-1" });

    assert.equal(token, "TOKEN-WIDGET");
    const post = calls.find((call) => call.url === `${ROOT}/connect_token`);
    assert.equal(post?.method, "POST");
    assert.equal(post?.headers["X-API-KEY"], "CHAVE");
    assert.equal(post?.headers["content-type"], "application/json");
    assert.deepEqual(JSON.parse(post?.body ?? "{}"), { options: { clientUserId: "usuario-1" } });
  });

  it("renova a chave e repete o POST do token quando a resposta é 401", async () => {
    let authCount = 0;
    const { send, calls } = fakeFetch((call) => {
      if (call.url.endsWith("/auth")) {
        authCount++;
        return { status: 200, body: { apiKey: `CHAVE-${authCount}` } };
      }
      if (call.headers["X-API-KEY"] === "CHAVE-1") return { status: 401, body: { message: "expirada" } };
      return { status: 200, body: { accessToken: "TOKEN-NOVO" } };
    });
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    assert.equal(await client.createConnectToken({ clientUserId: "usuario-1" }), "TOKEN-NOVO");
    assert.equal(authCount, 2);
    assert.equal(calls.filter((call) => call.url === `${ROOT}/connect_token`).length, 2);
  });

  it("guarda o ID do usuário que criou o item, para conferir o dono ao conectar", async () => {
    const { send } = fakeFetch((call) =>
      call.url.endsWith("/auth")
        ? { status: 200, body: { apiKey: "K" } }
        : { status: 200, body: { id: "item", status: "UPDATED", clientUserId: "usuario-1" } },
    );
    const client = createPluggyClient({ credentials, fetch: send, now: () => 0 });
    const item = await client.getItem("item");
    assert.equal(item.clientUserId, "usuario-1");
  });

  it("falha sem resposta do Pluggy vira mensagem genérica", () => {
    assert.match(describePluggyError(new Error("boom")), /Não foi possível sincronizar/);
  });
});

describe("dono da conexão", () => {
  it("aceita item do próprio usuário e item sem ID de usuário (criado fora do app)", () => {
    assert.equal(itemBelongsTo({ clientUserId: "usuario-1" }, "usuario-1"), true);
    assert.equal(itemBelongsTo({ clientUserId: null }, "usuario-1"), true);
    assert.equal(itemBelongsTo({}, "usuario-1"), true);
  });

  it("recusa item criado para outro usuário", () => {
    assert.equal(itemBelongsTo({ clientUserId: "usuario-2" }, "usuario-1"), false);
  });
});

describe("validação do ID da conexão", () => {
  it("aceita um UUID com espaços em volta e rejeita texto livre", () => {
    assert.equal(
      bankItemSchema.parse({ itemId: "  0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d  " }).itemId,
      "0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    );
    assert.equal(bankItemSchema.safeParse({ itemId: "cole aqui" }).success, false);
  });
});
