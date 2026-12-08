-- Routine — inventários, parte 2: pausar, editar e reabrir.
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- Estados: open (em andamento, a câmera lê) -> paused (pausado, pode editar) -> closed (encerrado).
-- Encerrado volta para pausado (reabrir) para poder editar de novo.

alter table inventories drop constraint if exists inventories_status_check;
alter table inventories add constraint inventories_status_check
  check (status in ('open', 'paused', 'closed'));

-- Códigos entram e saem enquanto o inventário está em andamento ou pausado.
-- Encerrado fica somente leitura. Cada operação tem a sua policy.
drop policy if exists "own inventory items" on inventory_items;
drop policy if exists "own inventory items read" on inventory_items;
drop policy if exists "own inventory items add" on inventory_items;
drop policy if exists "own inventory items remove" on inventory_items;

create policy "own inventory items read" on inventory_items
  for select using (user_id = auth.uid());

create policy "own inventory items add" on inventory_items
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from inventories i
      where i.id = inventory_id and i.user_id = auth.uid() and i.status in ('open', 'paused')
    )
  );

create policy "own inventory items remove" on inventory_items
  for delete using (
    user_id = auth.uid()
    and exists (
      select 1 from inventories i
      where i.id = inventory_id and i.user_id = auth.uid() and i.status in ('open', 'paused')
    )
  );
