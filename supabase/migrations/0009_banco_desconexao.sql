-- Routine — banco, desconexão: desconectar a conta não apaga o que já foi lançado ou vinculado.
-- Pendentes e ignoradas saem junto com a conexão. As que viraram lançamento ficam guardadas, sem conexão,
-- para não voltarem à revisão quando a mesma conta for conectada de novo.
-- Idempotente: pode ser executada mais de uma vez sem erro. Depende da 0008.
-- Regras: veja docs/PLANO_BANCO.md.

-- 1) a transação pode ficar sem conexão, mas só depois de já ter virado lançamento ou vínculo
alter table bank_transactions alter column connection_id drop not null;

alter table bank_transactions drop constraint if exists bank_transactions_connection_id_fkey;
alter table bank_transactions
  add constraint bank_transactions_connection_id_fkey
  foreign key (connection_id) references bank_connections (id) on delete set null;

alter table bank_transactions drop constraint if exists bank_transactions_connection_or_done;
alter table bank_transactions
  add constraint bank_transactions_connection_or_done
  check (connection_id is not null or status in ('imported', 'linked'));

-- 2) a regra de acesso aceita a transação sem conexão, desde que seja do próprio usuário
drop policy if exists "own bank transactions" on bank_transactions;
create policy "own bank transactions" on bank_transactions
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      connection_id is null
      or exists (select 1 from bank_connections c where c.id = connection_id and c.user_id = auth.uid())
    )
    and (entry_id is null or exists (select 1 from finance_entries e where e.id = entry_id and e.user_id = auth.uid()))
  );

-- 3) desconectar: antes de apagar a conexão, saem as pendentes e as ignoradas dela.
-- O "on delete set null" depois solta as que já viraram lançamento ou vínculo.
create or replace function bank_connection_release_rows() returns trigger
language plpgsql as $$
begin
  delete from bank_transactions where connection_id = old.id and status in ('new', 'ignored');
  return old;
end;
$$;

drop trigger if exists bank_connections_release_rows on bank_connections;
create trigger bank_connections_release_rows
  before delete on bank_connections
  for each row execute function bank_connection_release_rows();

-- 4) apagar um lançamento devolve a transação à revisão. Sem conexão, ela não tem para onde voltar,
-- então sai de vez. Se a conta for conectada de novo, o banco a traz de volta, se ainda estiver na janela de importação.
create or replace function bank_release_entry() returns trigger
language plpgsql as $$
begin
  delete from bank_transactions where entry_id = old.id and connection_id is null;
  update bank_transactions set status = 'new', entry_id = null where entry_id = old.id;
  return old;
end;
$$;
