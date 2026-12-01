-- Routine — financeiro: entradas e saídas, compras parceladas (dívidas) e gastos fixos mensais.
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- Sem esta migração, a aba Financeiro mostra um aviso e o restante do app segue funcionando.
-- Regras: veja docs/PLANO_FINANCEIRO.md.

create table if not exists finance_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) between 1 and 120),
  -- centavos, sempre inteiros (R$ 1.000,01 = 100001)
  amount_cents integer not null check (amount_cents between 1 and 1000000000),
  -- a lista de categorias fica no app (lib/finance/catalog.ts), não no banco
  category text not null check (char_length(category) between 1 and 40),
  payment_method text not null check (
    payment_method in ('pix', 'credit', 'debit', 'cash', 'boleto', 'transfer', 'other')
  ),
  occurred_on date not null,
  -- parcelado: total de parcelas (N) e parcela atual (k); k parcelas já aconteceram
  installments_total integer check (installments_total is null or installments_total between 2 and 48),
  installment_current integer,
  -- fixo: conta em todo mês a partir do mês do lançamento
  recurring boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_installments_pair check (
    (installments_total is null and installment_current is null)
    or (installments_total is not null and installment_current between 1 and installments_total)
  ),
  constraint finance_installment_is_expense check (installments_total is null or kind = 'expense'),
  constraint finance_installment_not_recurring check (installments_total is null or not recurring)
);

create index if not exists finance_entries_user_date_idx on finance_entries (user_id, occurred_on);

alter table finance_entries enable row level security;

drop policy if exists "own finance entries" on finance_entries;
create policy "own finance entries" on finance_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists finance_entries_set_updated_at on finance_entries;
create trigger finance_entries_set_updated_at
  before update on finance_entries
  for each row execute function set_updated_at();
