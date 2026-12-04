-- Routine — banco: a conexão da conta Nubank (Pluggy, via Meu Pluggy) e as transações importadas para revisão.
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- Sem esta migração, a seção Banco mostra um aviso e o restante do Financeiro segue normal.
-- Regras: veja docs/PLANO_BANCO.md.

create table if not exists bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  provider text not null default 'meu_pluggy' check (provider in ('meu_pluggy')),
  institution text not null default 'Nubank' check (char_length(institution) between 1 and 60),
  -- id do item no Pluggy. O app guarda só esse identificador, nunca a senha do banco.
  item_id text not null check (char_length(item_id) between 10 and 80),
  item_status text check (item_status is null or char_length(item_status) <= 40),
  last_error text check (last_error is null or char_length(last_error) <= 300),
  consent_expires_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bank_connections_user_item_unique unique (user_id, item_id)
);

create table if not exists bank_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  connection_id uuid not null references bank_connections (id) on delete cascade,
  -- id da transação no Pluggy: a mesma transação nunca entra duas vezes para o mesmo usuário
  external_id text not null check (char_length(external_id) between 1 and 200),
  account_kind text not null check (account_kind in ('checking', 'credit')),
  kind text not null check (kind in ('income', 'expense')),
  amount_cents integer not null check (amount_cents between 1 and 1000000000),
  occurred_on date not null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  -- sugestões do app; a revisão permite trocar antes de lançar
  category text not null check (char_length(category) between 1 and 40),
  payment_method text not null check (
    payment_method in ('pix', 'credit', 'debit', 'cash', 'boleto', 'transfer', 'other')
  ),
  installment_label text check (installment_label is null or char_length(installment_label) <= 40),
  status text not null default 'new' check (status in ('new', 'linked', 'imported', 'ignored')),
  ignored_reason text check (
    ignored_reason is null or ignored_reason in ('card_payment', 'card_credit', 'rule', 'manual')
  ),
  -- lançamento criado (imported) ou escolhido (linked). Apagar o lançamento volta a transação para a revisão.
  entry_id uuid references finance_entries (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bank_transactions_external_unique unique (user_id, external_id)
);

create index if not exists bank_transactions_review_idx on bank_transactions (user_id, status, occurred_on);

-- um lançamento do Financeiro não fica ligado a duas transações do banco
create unique index if not exists bank_transactions_entry_unique on bank_transactions (entry_id) where entry_id is not null;

create table if not exists bank_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  -- texto normalizado (minúsculas, sem acento) que aparece na descrição, ex.: "transferencia para caixinha"
  match_text text not null check (char_length(match_text) between 2 and 120),
  created_at timestamptz not null default now(),
  constraint bank_rules_user_match_unique unique (user_id, match_text)
);

alter table bank_connections enable row level security;
alter table bank_transactions enable row level security;
alter table bank_rules enable row level security;

drop policy if exists "own bank connections" on bank_connections;
create policy "own bank connections" on bank_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- a transação só aponta para conexão e lançamento do próprio usuário (a chave estrangeira não confere o dono)
drop policy if exists "own bank transactions" on bank_transactions;
create policy "own bank transactions" on bank_transactions
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from bank_connections c where c.id = connection_id and c.user_id = auth.uid())
    and (entry_id is null or exists (select 1 from finance_entries e where e.id = entry_id and e.user_id = auth.uid()))
  );

drop policy if exists "own bank rules" on bank_rules;
create policy "own bank rules" on bank_rules
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists bank_connections_set_updated_at on bank_connections;
create trigger bank_connections_set_updated_at
  before update on bank_connections
  for each row execute function set_updated_at();

drop trigger if exists bank_transactions_set_updated_at on bank_transactions;
create trigger bank_transactions_set_updated_at
  before update on bank_transactions
  for each row execute function set_updated_at();

-- Apagar um lançamento (inclusive um pagamento de conta) devolve a transação ligada a ele para a revisão.
-- Roda antes do delete, para o "on delete set null" não deixar a transação marcada como lançada sem lançamento.
create or replace function bank_release_entry() returns trigger
language plpgsql as $$
begin
  update bank_transactions set status = 'new', entry_id = null where entry_id = old.id;
  return old;
end;
$$;

drop trigger if exists finance_entries_release_bank on finance_entries;
create trigger finance_entries_release_bank
  before delete on finance_entries
  for each row execute function bank_release_entry();
