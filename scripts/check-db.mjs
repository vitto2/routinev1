// Verifica as migrations do Routine em um Postgres em memória (PGlite):
// 1) executa 0001..0004 (e 0004 de novo, para provar idempotência);
// 2) testa triggers, RLS entre dois usuários e constraints;
// 3) compara types/database.types.ts (escrito à mão) com o schema real.
// Uso: npm run check:db   (não toca no seu Supabase: tudo roda em memória)
// Ao criar uma migration nova, acrescente o nome dela na lista MIGRATIONS abaixo.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = process.argv[2] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS = ["0001_init", "0002_rls", "0003_onboarding_push", "0004_v2", "0005_pending_nudges", "0006_financeiro", "0007_contas_pendentes", "0008_banco", "0009_banco_desconexao", "0010_inventarios", "0011_inventario_pausa"];

let pgcrypto = null;
try {
  ({ pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto"));
} catch {
  /* gen_random_uuid() já é nativo no PG13+; a extensão é só um create if not exists */
}

const db = new PGlite(pgcrypto ? { extensions: { pgcrypto } } : {});

let passed = 0;
const failures = [];
const notes = [];

function ok(name) {
  passed++;
  console.log(`  PASS  ${name}`);
}
function fail(name, detail) {
  failures.push(`${name}: ${detail}`);
  console.log(`  FAIL  ${name}\n        -> ${detail}`);
}
async function check(name, fn) {
  try {
    const result = await fn();
    if (result === false) fail(name, "condição falsa");
    else ok(name);
  } catch (e) {
    fail(name, e.message);
  }
}
async function expectError(name, pattern, fn) {
  try {
    await fn();
    fail(name, "deveria ter falhado, mas passou");
  } catch (e) {
    if (pattern.test(e.message)) ok(name);
    else fail(name, `erro inesperado: ${e.message}`);
  }
}

async function as(userId, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
const q = (sql, params) => db.query(sql, params);

// ---------------------------------------------------------------- stubs do Supabase
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
`);

// ---------------------------------------------------------------- 1. migrations
console.log("\n[1] Migrations");
const migDir = path.join(repo, "supabase", "migrations");
async function runMigration(file, label = file) {
  const sql = fs.readFileSync(path.join(migDir, file + ".sql"), "utf8");
  try {
    await db.exec(sql);
    ok(`${label} executa sem erro`);
    return true;
  } catch (e) {
    fail(`${label} executa sem erro`, e.message);
    return false;
  }
}
for (const f of MIGRATIONS) {
  if (!(await runMigration(f))) {
    console.log("\nAbortando: migration falhou.");
    process.exit(1);
  }
}
// A última migration precisa poder rodar de novo sem erro (o SQL Editor costuma ser reexecutado).
const LAST = MIGRATIONS[MIGRATIONS.length - 1];
await runMigration(LAST, `${LAST} (2ª execução, idempotência)`);

await db.exec(`
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant all on all tables in schema public to authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
`);

const TABLES = ["profiles", "pillars", "habits", "habit_schedules", "habit_logs", "tasks", "routines", "push_subscriptions", "bank_connections", "bank_transactions", "bank_rules"];
// tipos conferidos com o schema real na seção 5 (as tabelas de finanças têm RLS testada na seção 4b)
const TYPED_TABLES = [...TABLES, "finance_entries", "finance_bills", "finance_bill_payments"];

await check("RLS ligado em todas as tabelas do app", async () => {
  const { rows } = await q(
    `select tablename from pg_tables where schemaname = 'public' and not rowsecurity`,
  );
  if (rows.length) throw new Error("sem RLS: " + rows.map((r) => r.tablename).join(", "));
});
await check("toda tabela tem ao menos uma policy", async () => {
  const { rows } = await q(
    `select t.tablename from pg_tables t where t.schemaname = 'public'
       and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)`,
  );
  if (rows.length) throw new Error("sem policy: " + rows.map((r) => r.tablename).join(", "));
});
await check("existe unique (habit_id, log_date) para o upsert dos registros", async () => {
  const { rows } = await q(
    `select 1 from pg_constraint where conrelid = 'public.habit_logs'::regclass and contype = 'u'
       and (select array_agg(attname order by attname) from pg_attribute
              where attrelid = conrelid and attnum = any(conkey)) = array['habit_id','log_date']::name[]`,
  );
  return rows.length === 1;
});
await check("existe unique (endpoint) para o upsert das assinaturas push", async () => {
  const { rows } = await q(
    `select 1 from pg_constraint where conrelid = 'public.push_subscriptions'::regclass and contype = 'u'`,
  );
  return rows.length >= 1;
});

// ---------------------------------------------------------------- 2. trigger handle_new_user
console.log("\n[2] Trigger handle_new_user (cadastro por email e Google)");
const ids = {};
async function newUser(key, meta, email = `${key}@teste.local`) {
  const { rows } = await q(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [email, JSON.stringify(meta)],
  );
  ids[key] = rows[0].id;
}
await newUser("A", { display_name: "Ana", timezone: "America/Sao_Paulo" });
await newUser("B", { display_name: "Bia", timezone: "America/New_York" });
await newUser("G1", { full_name: "Gabi Google" });
await newUser("G2", { name: "Gil Name" });
await newUser("E", { display_name: "", full_name: "Eva Full" });
await newUser("N", {});

async function profile(key) {
  const { rows } = await q(`select display_name, timezone from profiles where id = $1`, [ids[key]]);
  return rows[0];
}
await check("email: usa display_name e timezone enviados", async () => {
  const p = await profile("A");
  return p.display_name === "Ana" && p.timezone === "America/Sao_Paulo";
});
await check("email: fuso diferente é preservado", async () => (await profile("B")).timezone === "America/New_York");
await check("Google: usa full_name quando não há display_name", async () => (await profile("G1")).display_name === "Gabi Google");
await check("Google: usa name como último recurso", async () => (await profile("G2")).display_name === "Gil Name");
await check("display_name vazio cai para full_name", async () => (await profile("E")).display_name === "Eva Full");
await check("sem metadados: nome nulo e fuso padrão", async () => {
  const p = await profile("N");
  return p.display_name === null && p.timezone === "America/Sao_Paulo";
});

// ---------------------------------------------------------------- 3. RLS entre dois usuários
console.log("\n[3] RLS: usuário A cria dados, usuário B não pode vê-los nem alterá-los");
const A = ids.A;
const B = ids.B;
const s = {};

await as(A, async () => {
  s.pillar = (await q(`insert into pillars (user_id, name) values ($1, 'Saúde') returning id`, [A])).rows[0].id;
  s.routine = (await q(`insert into routines (user_id, name, period) values ($1, 'Manhã', 'morning') returning id`, [A])).rows[0].id;
  s.habit = (
    await q(
      `insert into habits (user_id, pillar_id, name, habit_type, tracking_type, target_value, target_unit,
                           reminder_time, challenge_days, challenge_start_date, routine_id)
       values ($1, $2, 'Beber água', 'build', 'quantity', 3000, 'ml', '08:30', 21, '2026-10-01', $3) returning id`,
      [A, s.pillar, s.routine],
    )
  ).rows[0].id;
  await q(`insert into habit_schedules (habit_id, schedule_type, start_date) values ($1, 'daily', '2026-10-01')`, [s.habit]);
  await q(`insert into habit_logs (habit_id, user_id, log_date, value, completed) values ($1, $2, '2026-10-02', 500, false)`, [s.habit, A]);
  await q(`insert into tasks (user_id, title, due_date) values ($1, 'Pagar conta', '2026-10-05')`, [A]);
  await q(`insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/abc', 'k', 'a')`, [A]);
});
ok("A consegue criar pilar, rotina, hábito (com campos V2), agenda, registro, tarefa e assinatura");

// banco: conexão, uma transação e uma regra de A (usados pelo teste de isolamento abaixo)
await as(A, async () => {
  s.bankConn = (
    await q(`insert into bank_connections (user_id, item_id, institution) values ($1, 'a1b2c3d4-0000-0000-0000-00000000000a', 'Nubank') returning id`, [A])
  ).rows[0].id;
  s.bankTx = (
    await q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
       values ($1, $2, 'tx-A-1', 'checking', 'expense', 1200, '2026-11-20', 'Mercado', 'food', 'pix') returning id`,
      [A, s.bankConn],
    )
  ).rows[0].id;
  await q(`insert into bank_rules (user_id, match_text) values ($1, 'caixinha')`, [A]);
});

for (const t of TABLES) {
  await check(`B não enxerga linhas de A em ${t}`, async () => {
    // confirma antes que a linha existe (como dono), para o "0" ter significado
    const where = t === "profiles" ? "id = $1" : t === "habit_schedules" ? "habit_id = $1" : "user_id = $1";
    const key = t === "habit_schedules" ? s.habit : A;
    const mine = await q(`select count(*)::int as n from ${t} where ${where}`, [key]);
    if (mine.rows[0].n === 0) throw new Error("dado de A não existe: teste inválido");
    const seen = await as(B, () => q(`select count(*)::int as n from ${t} where ${where}`, [key]));
    return seen.rows[0].n === 0;
  });
}
await check("B só enxerga o próprio perfil", async () => {
  const { rows } = await as(B, () => q(`select id from profiles`));
  return rows.length === 1 && rows[0].id === B;
});

await check("B não consegue editar o hábito de A (0 linhas)", async () => {
  const r = await as(B, () => q(`update habits set name = 'hack' where id = $1`, [s.habit]));
  return r.affectedRows === 0;
});
await check("B não consegue apagar registros de A (0 linhas)", async () => {
  const r = await as(B, () => q(`delete from habit_logs where habit_id = $1`, [s.habit]));
  return r.affectedRows === 0;
});
await check("B não consegue editar o perfil de A (0 linhas)", async () => {
  const r = await as(B, () => q(`update profiles set display_name = 'x' where id = $1`, [A]));
  return r.affectedRows === 0;
});
await expectError("B não pode criar rotina em nome de A", /row-level security/i, () =>
  as(B, () => q(`insert into routines (user_id, name) values ($1, 'x')`, [A])),
);
await expectError("B não pode criar pilar em nome de A", /row-level security/i, () =>
  as(B, () => q(`insert into pillars (user_id, name) values ($1, 'x')`, [A])),
);
await expectError("B não pode registrar progresso no hábito de A", /not allowed to log habit/i, () =>
  as(B, () => q(`insert into habit_logs (habit_id, user_id, log_date) values ($1, $2, '2026-10-03')`, [s.habit, B])),
);
await expectError("B não pode criar agenda em hábito de A", /row-level security/i, () =>
  as(B, () => q(`insert into habit_schedules (habit_id, schedule_type) values ($1, 'daily')`, [s.habit])),
);
await expectError("B não pode criar perfil com o id de A", /row-level security|duplicate key/i, () =>
  as(B, () => q(`insert into profiles (id) values ($1)`, [A])),
);

await check("A: user_id forjado no registro é corrigido pelo trigger", async () => {
  await as(A, () =>
    q(`insert into habit_logs (habit_id, user_id, log_date, completed) values ($1, $2, '2026-10-03', true)`, [s.habit, B]),
  );
  const { rows } = await q(`select user_id from habit_logs where habit_id = $1 and log_date = '2026-10-03'`, [s.habit]);
  return rows[0].user_id === A;
});

await check("upsert de registro (on conflict habit_id,log_date) atualiza a mesma linha", async () => {
  await as(A, () =>
    q(
      `insert into habit_logs (habit_id, user_id, log_date, value, completed) values ($1, $2, '2026-10-02', 3000, true)
       on conflict (habit_id, log_date) do update set value = excluded.value, completed = excluded.completed, user_id = excluded.user_id`,
      [s.habit, A],
    ),
  );
  const { rows } = await q(`select value::int as v, completed from habit_logs where habit_id = $1 and log_date = '2026-10-02'`, [s.habit]);
  return rows.length === 1 && rows[0].v === 3000 && rows[0].completed === true;
});
await check("upsert só de nota preserva value/completed existentes", async () => {
  await as(A, () =>
    q(
      `insert into habit_logs (habit_id, user_id, log_date, note) values ($1, $2, '2026-10-02', 'ótimo dia')
       on conflict (habit_id, log_date) do update set note = excluded.note`,
      [s.habit, A],
    ),
  );
  const { rows } = await q(`select value::int as v, completed, note from habit_logs where habit_id = $1 and log_date = '2026-10-02'`, [s.habit]);
  return rows[0].v === 3000 && rows[0].completed === true && rows[0].note === "ótimo dia";
});

// Push: o endpoint é único. Reaproveitar o de outra conta é bloqueado (protege contra
// sequestro); por isso o app cria uma assinatura nova a cada ativação e a revoga ao sair.
await expectError("push: não dá para tomar o endpoint de outra conta", /row-level security/i, () =>
  as(B, () =>
    q(
      `insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/abc', 'k2', 'a2')
       on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [B],
    ),
  ),
);
await check("push: outra conta com endpoint novo registra normalmente", async () => {
  await as(B, () =>
    q(
      `insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/novo', 'k3', 'a3')
       on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
      [B],
    ),
  );
  const { rows } = await as(B, () => q(`select count(*)::int as n from push_subscriptions`));
  return rows[0].n === 1; // só enxerga a própria
});
await check("push: remover por endpoint só afeta a própria assinatura", async () => {
  const r = await as(B, () => q(`delete from push_subscriptions where endpoint = 'https://push.example/abc'`));
  const still = await q(`select count(*)::int as n from push_subscriptions where endpoint = 'https://push.example/abc'`);
  return r.affectedRows === 0 && still.rows[0].n === 1;
});

// ---------------------------------------------------------------- 4. constraints e cascatas
console.log("\n[4] Constraints e cascatas");
await expectError("routines.period rejeita valor inválido", /check constraint/i, () =>
  as(A, () => q(`insert into routines (user_id, name, period) values ($1, 'x', 'weekly')`, [A])),
);
await expectError("habits rejeita habit_type inválido", /check constraint/i, () =>
  as(A, () => q(`insert into habits (user_id, name, habit_type, tracking_type) values ($1, 'x', 'foo', 'checkbox')`, [A])),
);
await check("apagar rotina zera habits.routine_id (on delete set null)", async () => {
  await q(`delete from routines where id = $1`, [s.routine]);
  const { rows } = await q(`select routine_id from habits where id = $1`, [s.habit]);
  return rows[0].routine_id === null;
});
// ---------------------------------------------------------------- 4b. contas pendentes (migração 0007)
console.log("\n[4b] Contas pendentes");
await expectError("conta mensal exige dia do vencimento", /check constraint/i, () =>
  q(`insert into finance_bills (user_id, description, amount_cents, category, payment_method, kind, start_month)
     values ($1, 'x', 100, 'bills', 'pix', 'monthly', '2026-06')`, [A]),
);
await expectError("conta avulsa não aceita dia do vencimento", /check constraint/i, () =>
  q(`insert into finance_bills (user_id, description, amount_cents, category, payment_method, kind, due_on, due_day)
     values ($1, 'x', 100, 'bills', 'pix', 'once', '2026-11-27', 5)`, [A]),
);
const bill = (await q(
  `insert into finance_bills (user_id, description, amount_cents, category, payment_method, kind, due_day, start_month)
   values ($1, 'Conta de luz', 18000, 'bills', 'pix', 'monthly', 10, '2026-06') returning id`, [A])).rows[0].id;
const pay = async (period) => {
  const entry = (await q(
    `insert into finance_entries (user_id, kind, description, amount_cents, category, payment_method, occurred_on)
     values ($1, 'expense', 'Conta de luz', 18000, 'bills', 'pix', '2026-12-02') returning id`, [A])).rows[0].id;
  await q(`insert into finance_bill_payments (user_id, bill_id, period, entry_id) values ($1, $2, $3, $4)`, [A, bill, period, entry]);
  return entry;
};
const firstEntry = await pay("2026-12");
await expectError("uma conta só pode ser paga uma vez por período", /unique|duplicate/i, () => pay("2026-12"));
await check("apagar a saída desfaz o pagamento (cascata) e a conta volta a pendente", async () => {
  await q(`delete from finance_entries where id = $1`, [firstEntry]);
  const { rows } = await q(`select count(*)::int as n from finance_bill_payments where bill_id = $1 and period = '2026-12'`, [bill]);
  return rows[0].n === 0;
});
await check("B não vê as contas nem os pagamentos de A (RLS)", async () => {
  const seenBills = await as(B, () => q(`select count(*)::int as n from finance_bills where user_id = $1`, [A]));
  const seenPayments = await as(B, () => q(`select count(*)::int as n from finance_bill_payments where user_id = $1`, [A]));
  return seenBills.rows[0].n === 0 && seenPayments.rows[0].n === 0;
});
await expectError("B não pode pagar a conta de A com uma saída própria", /row-level security/i, () =>
  as(B, async () => {
    const own = (await q(
      `insert into finance_entries (user_id, kind, description, amount_cents, category, payment_method, occurred_on)
       values ($1, 'expense', 'x', 100, 'bills', 'pix', '2026-12-02') returning id`, [B])).rows[0].id;
    return q(`insert into finance_bill_payments (user_id, bill_id, period, entry_id) values ($1, $2, '2026-11', $3)`, [B, bill, own]);
  }),
);

// ---------------------------------------------------------------- 4c. banco (migração 0008)
console.log("\n[4c] Banco: conexões e transações importadas");
s.bankConnB = await as(B, async () =>
  (await q(`insert into bank_connections (user_id, item_id) values ($1, 'b1b2c3d4-0000-0000-0000-00000000000b') returning id`, [B])).rows[0].id,
);
await expectError("item do Pluggy com ID curto é rejeitado", /check constraint/i, () =>
  as(A, () => q(`insert into bank_connections (user_id, item_id) values ($1, 'curto')`, [A])),
);
await expectError("a mesma conexão não entra duas vezes para o mesmo usuário", /unique|duplicate/i, () =>
  as(A, () => q(`insert into bank_connections (user_id, item_id) values ($1, 'a1b2c3d4-0000-0000-0000-00000000000a')`, [A])),
);
await expectError("transação não aceita conexão de outro usuário", /row-level security/i, () =>
  as(A, () =>
    q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
       values ($1, $2, 'tx-X', 'checking', 'expense', 100, '2026-11-20', 'x', 'food', 'pix')`,
      [A, s.bankConnB],
    ),
  ),
);
await expectError("a mesma transação do banco não entra duas vezes para o mesmo usuário", /unique|duplicate/i, () =>
  as(A, () =>
    q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
       values ($1, $2, 'tx-A-1', 'checking', 'expense', 999, '2026-11-21', 'Outra', 'food', 'pix')`,
      [A, s.bankConn],
    ),
  ),
);
await expectError("motivo de ignorar inválido é rejeitado", /check constraint/i, () =>
  as(A, () => q(`update bank_transactions set status = 'ignored', ignored_reason = 'foo' where id = $1`, [s.bankTx])),
);
await expectError("a mesma regra não entra duas vezes para o mesmo usuário", /unique|duplicate/i, () =>
  as(A, () => q(`insert into bank_rules (user_id, match_text) values ($1, 'caixinha')`, [A])),
);
const entryB = await as(B, () =>
  q(
    `insert into finance_entries (user_id, kind, description, amount_cents, category, payment_method, occurred_on)
     values ($1, 'expense', 'Mercado B', 1200, 'food', 'pix', '2026-11-20') returning id`,
    [B],
  ),
);
await expectError("transação não se liga a lançamento de outro usuário", /row-level security/i, () =>
  as(A, () => q(`update bank_transactions set status = 'linked', entry_id = $2 where id = $1`, [s.bankTx, entryB.rows[0].id])),
);
const entryA = (
  await as(A, () =>
    q(
      `insert into finance_entries (user_id, kind, description, amount_cents, category, payment_method, occurred_on)
       values ($1, 'expense', 'Mercado', 1200, 'food', 'pix', '2026-11-20') returning id`,
      [A],
    ),
  )
).rows[0].id;
await check("ligar a transação a um lançamento próprio funciona", async () => {
  await as(A, () => q(`update bank_transactions set status = 'linked', entry_id = $2 where id = $1`, [s.bankTx, entryA]));
  const { rows } = await q(`select status, entry_id from bank_transactions where id = $1`, [s.bankTx]);
  return rows[0].status === "linked" && rows[0].entry_id === entryA;
});
await expectError("um lançamento não fica ligado a duas transações", /unique|duplicate/i, () =>
  as(A, () =>
    q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method, entry_id)
       values ($1, $2, 'tx-A-2', 'checking', 'expense', 1200, '2026-11-20', 'Mercado 2', 'food', 'pix', $3)`,
      [A, s.bankConn, entryA],
    ),
  ),
);
await check("apagar o lançamento devolve a transação para revisar (trigger)", async () => {
  await as(A, () => q(`delete from finance_entries where id = $1`, [entryA]));
  const { rows } = await q(`select status, entry_id from bank_transactions where id = $1`, [s.bankTx]);
  return rows[0].status === "new" && rows[0].entry_id === null;
});

// ---------------------------------------------------------------- 4d. banco: desconectar (migração 0009)
console.log("\n[4d] Banco: desconectar mantém o que já foi lançado");
const entryImp = (
  await as(A, () =>
    q(
      `insert into finance_entries (user_id, kind, description, amount_cents, category, payment_method, occurred_on)
       values ($1, 'expense', 'Padaria', 800, 'food', 'pix', '2026-11-22') returning id`,
      [A],
    ),
  )
).rows[0].id;
await as(A, async () => {
  await q(
    `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method, status, entry_id)
     values ($1, $2, 'tx-A-imp', 'checking', 'expense', 800, '2026-11-22', 'Padaria', 'food', 'pix', 'imported', $3)`,
    [A, s.bankConn, entryImp],
  );
  await q(
    `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method, status, ignored_reason)
     values ($1, $2, 'tx-A-ign', 'checking', 'expense', 500, '2026-11-22', 'Ignorada', 'other', 'pix', 'ignored', 'manual')`,
    [A, s.bankConn],
  );
});
await as(B, () =>
  q(
    `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
     values ($1, $2, 'tx-B-1', 'checking', 'expense', 300, '2026-11-22', 'Café', 'food', 'pix')`,
    [B, s.bankConnB],
  ),
);
await check("desconectar apaga as pendentes e as ignoradas, e guarda o que já foi lançado", async () => {
  await as(A, () => q(`delete from bank_connections where id = $1`, [s.bankConn]));
  const { rows } = await q(`select external_id, status, connection_id from bank_transactions where user_id = $1`, [A]);
  return rows.length === 1 && rows[0].external_id === "tx-A-imp" && rows[0].status === "imported" && rows[0].connection_id === null;
});
await check("desconectar a conta de A não mexe nas pendentes de B", async () => {
  const { rows } = await q(
    `select count(*)::int as n from bank_transactions where user_id = $1 and external_id = 'tx-B-1' and connection_id = $2`,
    [B, s.bankConnB],
  );
  return rows[0].n === 1;
});
await check("o dono enxerga e edita a transação guardada, mesmo sem conexão", async () => {
  const { rows } = await as(A, () =>
    q(`update bank_transactions set category = 'food' where user_id = $1 and external_id = 'tx-A-imp' returning id`, [A]),
  );
  return rows.length === 1;
});
await check("B não enxerga a transação guardada de A", async () => {
  const { rows } = await as(B, () => q(`select id from bank_transactions where external_id = 'tx-A-imp'`));
  return rows.length === 0;
});
await expectError("transação sem conexão só existe depois de lançada ou vinculada", /check constraint/i, () =>
  as(A, () =>
    q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
       values ($1, null, 'tx-A-orfa', 'checking', 'expense', 100, '2026-11-22', 'Solta', 'other', 'pix')`,
      [A],
    ),
  ),
);
await check("reconectar a mesma conta não reimporta o que já foi lançado", async () => {
  const conn2 = await as(A, () =>
    q(`insert into bank_connections (user_id, item_id) values ($1, 'a1b2c3d4-0000-0000-0000-00000000000a') returning id`, [A]),
  );
  const { rows } = await as(A, () =>
    q(
      `insert into bank_transactions (user_id, connection_id, external_id, account_kind, kind, amount_cents, occurred_on, description, category, payment_method)
       values ($1, $2, 'tx-A-imp', 'checking', 'expense', 800, '2026-11-22', 'Padaria', 'food', 'pix')
       on conflict (user_id, external_id) do nothing returning id`,
      [A, conn2.rows[0].id],
    ),
  );
  const total = await q(`select count(*)::int as n from bank_transactions where user_id = $1 and external_id = 'tx-A-imp'`, [A]);
  return rows.length === 0 && total.rows[0].n === 1;
});
await check("apagar o lançamento de uma transação guardada tira a transação de vez", async () => {
  await as(A, () => q(`delete from finance_entries where id = $1`, [entryImp]));
  const { rows } = await q(`select count(*)::int as n from bank_transactions where user_id = $1 and external_id = 'tx-A-imp'`, [A]);
  return rows[0].n === 0;
});

await check("apagar usuário remove perfil e todos os dados dele (cascade)", async () => {
  await q(`delete from auth.users where id = $1`, [A]);
  for (const t of ["profiles", "pillars", "habits", "habit_logs", "tasks", "bank_connections", "bank_transactions", "bank_rules"]) {
    const col = t === "profiles" ? "id" : "user_id";
    const { rows } = await q(`select count(*)::int as n from ${t} where ${col} = $1`, [A]);
    if (rows[0].n !== 0) throw new Error(`sobrou linha em ${t}`);
  }
  const sched = await q(`select count(*)::int as n from habit_schedules where habit_id = $1`, [s.habit]);
  if (sched.rows[0].n !== 0) throw new Error("sobrou agenda");
});

// ---------------------------------------------------------------- 4e. inventários (migrações 0010 e 0011)
console.log("\n[4e] Inventários: estados, edição e isolamento");
await newUser("C", { display_name: "Caio", timezone: "America/Sao_Paulo" }, "c@teste.local");
const C = ids.C;
const invA = (await as(C, () => q(`insert into inventories (user_id, name) values ($1, 'Inv A') returning id`, [C]))).rows[0].id;
const itemIn = (code) => as(C, () =>
  q(`insert into inventory_items (user_id, inventory_id, code, format) values ($1, $2, $3, 'CODE_128')`, [C, invA, code]),
);
await check("inventário em andamento aceita leitura", async () => {
  await itemIn("CT60-A");
  const { rows } = await q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invA]);
  return rows[0].n === 1;
});
await check("o mesmo código não entra duas vezes (insert com on conflict do nothing, como o app faz)", async () => {
  await as(C, () =>
    q(
      `insert into inventory_items (user_id, inventory_id, code, format) values ($1, $2, 'CT60-A', 'CODE_128')
       on conflict (inventory_id, code) do nothing`,
      [C, invA],
    ),
  );
  const { rows } = await q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invA]);
  return rows[0].n === 1;
});
await check("pausar: grava 'paused' sem data de encerramento", async () => {
  await as(C, () => q(`update inventories set status = 'paused', closed_at = null where id = $1`, [invA]));
  const { rows } = await q(`select status from inventories where id = $1`, [invA]);
  return rows[0].status === "paused";
});
await check("pausado aceita inclusão e remoção de código", async () => {
  await itemIn("CT60-B");
  const removed = await as(C, () => q(`delete from inventory_items where inventory_id = $1 and code = 'CT60-B'`, [invA]));
  return removed.affectedRows === 1;
});
await check("encerrar: grava 'closed' com data de encerramento", async () => {
  await as(C, () => q(`update inventories set status = 'closed', closed_at = now() where id = $1`, [invA]));
  const { rows } = await q(`select status, closed_at from inventories where id = $1`, [invA]);
  return rows[0].status === "closed" && rows[0].closed_at !== null;
});
await expectError("encerrado recusa inclusão de código (RLS)", /row-level security/i, () => itemIn("CT60-C"));
await check("encerrado não deixa remover código (0 linhas)", async () => {
  const r = await as(C, () => q(`delete from inventory_items where inventory_id = $1 and code = 'CT60-A'`, [invA]));
  return r.affectedRows === 0;
});
await expectError("encerrado sem data de encerramento é recusado (constraint)", /check constraint/i, () =>
  as(C, () => q(`update inventories set status = 'paused' where id = $1`, [invA])),
);
await check("reabrir: volta a 'paused' e zera a data de encerramento", async () => {
  await as(C, () => q(`update inventories set status = 'paused', closed_at = null where id = $1`, [invA]));
  await itemIn("CT60-C");
  const { rows } = await q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invA]);
  return rows[0].n === 2;
});
await expectError("estado desconhecido é recusado", /check constraint/i, () =>
  as(C, () => q(`update inventories set status = 'arquivado' where id = $1`, [invA])),
);
await check("B não enxerga os códigos do inventário de A", async () => {
  const seen = await as(B, () => q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invA]));
  return seen.rows[0].n === 0;
});
await expectError("B não pode gravar código no inventário de A", /row-level security/i, () =>
  as(B, () => q(`insert into inventory_items (user_id, inventory_id, code, format) values ($1, $2, 'X', 'CODE_128')`, [B, invA])),
);

// ---------------------------------------------------------------- 4f. inventários: renomear, apagar e cascata (sem migração nova)
console.log("\n[4f] Inventários: renomear, apagar e cascata");
const invRename = (await as(C, () => q(`insert into inventories (user_id, name) values ($1, 'Inv nome') returning id`, [C]))).rows[0].id;
const createdBefore = new Date((await q(`select created_at from inventories where id = $1`, [invRename])).rows[0].created_at).getTime();
await check("dono renomeia inventário em andamento", async () => {
  const r = await as(C, () => q(`update inventories set name = $2 where id = $1`, [invRename, "Estoque da loja"]));
  const { rows } = await q(`select name from inventories where id = $1`, [invRename]);
  return r.affectedRows === 1 && rows[0].name === "Estoque da loja";
});
await check("renomear não mexe na data de criação", async () => {
  const { rows } = await q(`select created_at from inventories where id = $1`, [invRename]);
  return new Date(rows[0].created_at).getTime() === createdBefore;
});
await check("B não renomeia o inventário de C (0 linhas)", async () => {
  const r = await as(B, () => q(`update inventories set name = 'Invadido' where id = $1`, [invRename]));
  const { rows } = await q(`select name from inventories where id = $1`, [invRename]);
  return r.affectedRows === 0 && rows[0].name === "Estoque da loja";
});
const invClosed = (await as(C, () => q(`insert into inventories (user_id, name) values ($1, 'Inv encerrado') returning id`, [C]))).rows[0].id;
await as(C, () => q(`update inventories set status = 'closed', closed_at = now() where id = $1`, [invClosed]));
await check("renomear vale para inventário encerrado, e o estado não muda", async () => {
  const r = await as(C, () => q(`update inventories set name = 'Encerrado renomeado' where id = $1`, [invClosed]));
  const { rows } = await q(`select name, status from inventories where id = $1`, [invClosed]);
  return r.affectedRows === 1 && rows[0].name === "Encerrado renomeado" && rows[0].status === "closed";
});
const invEmpty = (await as(C, () => q(`insert into inventories (user_id, name) values ($1, 'Inv vazio') returning id`, [C]))).rows[0].id;
await check("dono apaga inventário vazio", async () => {
  const r = await as(C, () => q(`delete from inventories where id = $1`, [invEmpty]));
  const { rows } = await q(`select count(*)::int as n from inventories where id = $1`, [invEmpty]);
  return r.affectedRows === 1 && rows[0].n === 0;
});
const invWithCodes = (await as(C, () => q(`insert into inventories (user_id, name) values ($1, 'Inv com códigos') returning id`, [C]))).rows[0].id;
await as(C, () =>
  q(
    `insert into inventory_items (user_id, inventory_id, code, format) values ($1, $2, 'APAGAR-1', 'CODE_128'), ($1, $2, 'APAGAR-2', 'CODE_128')`,
    [C, invWithCodes],
  ),
);
await check("apagar inventário com códigos leva os códigos junto (cascata)", async () => {
  const before = await q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invWithCodes]);
  const r = await as(C, () => q(`delete from inventories where id = $1`, [invWithCodes]));
  const items = await q(`select count(*)::int as n from inventory_items where inventory_id = $1`, [invWithCodes]);
  const inv = await q(`select count(*)::int as n from inventories where id = $1`, [invWithCodes]);
  return before.rows[0].n === 2 && r.affectedRows === 1 && items.rows[0].n === 0 && inv.rows[0].n === 0;
});
await check("B não apaga o inventário encerrado de C (0 linhas)", async () => {
  const r = await as(B, () => q(`delete from inventories where id = $1`, [invClosed]));
  const { rows } = await q(`select count(*)::int as n from inventories where id = $1`, [invClosed]);
  return r.affectedRows === 0 && rows[0].n === 1;
});

// ---------------------------------------------------------------- 5. types vs schema
console.log("\n[5] types/database.types.ts x schema real");
const typesSrc = fs.readFileSync(path.join(repo, "types", "database.types.ts"), "utf8");

function block(src, startIdx) {
  // devolve o conteúdo entre a "{" na posição startIdx e a "}" correspondente
  let depth = 0;
  for (let i = startIdx; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(startIdx + 1, i);
    }
  }
  throw new Error("bloco não fechado");
}
function parseFields(body) {
  const out = {};
  for (const m of body.matchAll(/^\s*(\w+)(\?)?:\s*([^;]+);/gm)) {
    out[m[1]] = { optional: Boolean(m[2]), type: m[3].trim() };
  }
  return out;
}
const tablesStart = typesSrc.indexOf("Tables: {");
const tablesBody = block(typesSrc, typesSrc.indexOf("{", tablesStart));
const declared = {};
for (const m of tablesBody.matchAll(/^\s{6}(\w+): \{/gm)) {
  const open = tablesBody.indexOf("{", m.index);
  const body = block(tablesBody, open);
  const rowAt = body.indexOf("Row: {");
  const insAt = body.indexOf("Insert: {");
  declared[m[1]] = {
    row: parseFields(block(body, body.indexOf("{", rowAt))),
    insert: insAt >= 0 ? parseFields(block(body, body.indexOf("{", insAt))) : null,
  };
}

const tsKind = (udt) => {
  if (["int2", "int4", "int8", "numeric", "float4", "float8"].includes(udt)) return "number";
  if (udt === "bool") return "boolean";
  if (udt === "_int4" || udt === "_int2") return "number[]";
  return "string";
};
const baseKind = (t) => {
  const base = t.replace(/\|\s*null/g, "").trim();
  if (base === "number" || base === "boolean" || base === "number[]") return base;
  return "string"; // string ou union de literais (HabitType etc.)
};

for (const table of TYPED_TABLES) {
  const { rows } = await q(
    `select column_name, udt_name, is_nullable, column_default
       from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position`,
    [table],
  );
  const dbCols = Object.fromEntries(rows.map((r) => [r.column_name, r]));
  const decl = declared[table];

  await check(`${table}: tipos declarados`, async () => {
    if (!decl) throw new Error("tabela ausente em database.types.ts");
  });
  if (!decl) continue;

  await check(`${table}: mesmas colunas no tipo Row e no banco`, async () => {
    const a = Object.keys(decl.row).sort().join(",");
    const b = Object.keys(dbCols).sort().join(",");
    if (a !== b) {
      const onlyType = Object.keys(decl.row).filter((c) => !dbCols[c]);
      const onlyDb = Object.keys(dbCols).filter((c) => !decl.row[c]);
      throw new Error(`só no tipo: [${onlyType}] | só no banco: [${onlyDb}]`);
    }
  });
  await check(`${table}: nulabilidade e tipo base de cada coluna`, async () => {
    const problems = [];
    for (const [col, info] of Object.entries(dbCols)) {
      const d = decl.row[col];
      if (!d) continue;
      const declNullable = /\|\s*null/.test(d.type);
      if (declNullable !== (info.is_nullable === "YES")) problems.push(`${col}: nulável banco=${info.is_nullable} tipo=${d.type}`);
      if (baseKind(d.type) !== tsKind(info.udt_name)) problems.push(`${col}: banco=${info.udt_name} tipo=${d.type}`);
    }
    if (problems.length) throw new Error(problems.join(" | "));
  });
  if (decl.insert) {
    await check(`${table}: campos obrigatórios do Insert = NOT NULL sem default`, async () => {
      const problems = [];
      for (const [col, info] of Object.entries(dbCols)) {
        const d = decl.insert[col];
        if (!d) {
          problems.push(`${col}: ausente no Insert`);
          continue;
        }
        const required = info.is_nullable === "NO" && info.column_default === null;
        if (required === d.optional) problems.push(`${col}: banco ${required ? "obriga" : "dispensa"}, tipo ${d.optional ? "dispensa" : "obriga"}`);
      }
      if (problems.length) throw new Error(problems.join(" | "));
    });
  }
}

// ---------------------------------------------------------------- resumo
console.log(`\n${passed} verificações OK, ${failures.length} falhas`);
for (const n of notes) console.log("NOTA:", n);
if (failures.length) {
  console.log("\nFALHAS:");
  for (const f of failures) console.log(" -", f);
  process.exit(1);
}
