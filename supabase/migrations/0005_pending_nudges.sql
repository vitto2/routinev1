-- Routine — avisos de tarefas pendentes nos horários 9h, 12h, 15h, 18h e 21h
-- Idempotente: pode ser executada mais de uma vez sem erro.
-- O app continua funcionando sem ela; só os avisos de tarefas pendentes ficam desligados.

-- Último horário de aviso já tratado, no formato "AAAA-MM-DD@HH" (dia no fuso do usuário).
-- Evita repetir o mesmo aviso a cada execução do cron (a cada 5 min).
alter table profiles add column if not exists last_nudge_key text;
