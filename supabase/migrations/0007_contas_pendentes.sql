-- Routine — contas pendentes: contas fixas (todo mês) e avulsas, e o registro de cada pagamento.
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- Sem esta migração, o cartão "Contas pendentes" mostra um aviso e o restante do Financeiro segue normal.
-- Regras: veja docs/PLANO_CONTAS.md.

create table if not exists finance_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  -- centavos, sempre inteiros (R$ 180,00 = 18000)
  amount_cents integer not null check (amount_cents between 1 and 1000000000),
  -- categoria validada no app (lib/finance/catalog.ts), como nos lançamentos
  category text not null check (char_length(category) between 1 and 40),
  payment_method text not null check (
    payment_method in ('pix', 'credit', 'debit', 'cash', 'boleto', 'transfer', 'other')
  ),
  kind text not null check (kind in ('monthly', 'once')),
  -- conta mensal: dia do vencimento (1 a 31) e primeiro mês em que vence
  due_day integer check (due_day is null or due_day between 1 and 31),
  start_month text check (start_month is null or start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  -- conta avulsa: data do vencimento
  due_on date,
  active boolean not null default true,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_bills_shape check (
    (kind = 'monthly' and due_day is not null and start_month is not null and due_on is null)
    or (kind = 'once' and due_on is not null and due_day is null and start_month is null)
  )
);

create index if not exists finance_bills_user_active_idx on finance_bills (user_id, active);

create table if not exists finance_bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  bill_id uuid not null references finance_bills (id) on delete cascade,
  -- período da conta (AAAA-MM): o mês do vencimento
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  -- a saída que registrou o pagamento: apagar a saída desfaz o pagamento (cascata)
  entry_id uuid not null unique references finance_entries (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint finance_bill_payments_once_per_period unique (bill_id, period)
);

create index if not exists finance_bill_payments_user_idx on finance_bill_payments (user_id);

alter table finance_bills enable row level security;
alter table finance_bill_payments enable row level security;

drop policy if exists "own finance bills" on finance_bills;
create policy "own finance bills" on finance_bills
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- o pagamento só aponta para conta e saída do próprio usuário (a chave estrangeira não confere o dono)
drop policy if exists "own finance bill payments" on finance_bill_payments;
create policy "own finance bill payments" on finance_bill_payments
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from finance_bills b where b.id = bill_id and b.user_id = auth.uid())
    and exists (select 1 from finance_entries e where e.id = entry_id and e.user_id = auth.uid())
  );

drop trigger if exists finance_bills_set_updated_at on finance_bills;
create trigger finance_bills_set_updated_at
  before update on finance_bills
  for each row execute function set_updated_at();
