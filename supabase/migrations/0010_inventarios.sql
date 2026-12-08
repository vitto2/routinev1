-- Routine — inventários: uma lista de códigos lidos por inventário.
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- Sem esta migração, a tela Inventários mostra um aviso e o restante do app segue normal.

create table if not exists inventories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint inventories_closed_shape check ((status = 'closed') = (closed_at is not null))
);

create index if not exists inventories_user_created_idx on inventories (user_id, created_at desc);

create table if not exists inventory_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  inventory_id uuid not null references inventories (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 500),
  format text not null check (char_length(format) between 1 and 40),
  scanned_at timestamptz not null default now(),
  -- o mesmo código não entra duas vezes no mesmo inventário
  constraint inventory_items_once_per_inventory unique (inventory_id, code)
);

create index if not exists inventory_items_inventory_idx on inventory_items (inventory_id, scanned_at desc);

alter table inventories enable row level security;
alter table inventory_items enable row level security;

drop policy if exists "own inventories" on inventories;
create policy "own inventories" on inventories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- itens só entram e mudam em inventário aberto do próprio usuário; encerrado fica somente leitura
drop policy if exists "own inventory items" on inventory_items;
create policy "own inventory items" on inventory_items
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from inventories i
      where i.id = inventory_id and i.user_id = auth.uid() and i.status = 'open'
    )
  );
