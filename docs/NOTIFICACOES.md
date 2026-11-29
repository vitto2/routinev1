# Notificações, onboarding e instalação (PWA)

## O que o usuário recebe

| Aviso | Quando (fuso do usuário) |
|---|---|
| Tarefas pendentes | 9h, 12h, 15h, 18h e 21h, **só quando há tarefa pendente**. Traz os nomes: atrasadas primeiro, depois as de hoje. O aviso das 9h também conta os hábitos ainda não feitos |
| Aviso de tarefa com horário | 15 min antes do horário (e até 1h depois, se o cron atrasar), uma vez por tarefa |
| Lembrete de hábito | No horário escolhido no hábito, se ainda não foi feito |
| Revisão semanal | Domingo à noite (18h às 22h), uma vez por semana |

Os horários de tarefas pendentes ficam em `NUDGE_HOURS` (`lib/notifications/schedule.ts`).

As permissões são pedidas só quando o usuário toca em "Ativar lembretes" (final do onboarding ou Perfil).

## Como funciona

1. O navegador assina o Web Push (chaves VAPID) e a assinatura é salva em `push_subscriptions`.
2. O `pg_cron` do Supabase chama `POST /api/cron/reminders` a cada 5 minutos.
3. A rota valida o `CRON_SECRET`, lê os dados com a service role e envia os pushes. Cada horário de tarefas pendentes sai uma vez por dia: a chave do último aviso fica em `profiles.last_nudge_key` (migration 0005).

O plano Hobby da Vercel só aceita cron diário, por isso o agendamento fica no Supabase.

## Configuração (uma vez)

### 1. Migrations
No SQL Editor do Supabase, rode `supabase/migrations/0003_onboarding_push.sql` **uma vez**. Ela não pode ser rodada de novo: a segunda execução dá erro `already exists`, porque as policies têm nome fixo. Depois rode `supabase/migrations/0005_pending_nudges.sql` (esta pode rodar de novo sem problema).
Sem a `0003` as assinaturas não são salvas. Sem a `0005` os avisos de tarefas pendentes ficam desligados; os outros continuam.

Para conferir o que já está aplicado, rode no SQL Editor:

```sql
select
  to_regclass('public.push_subscriptions') is not null as m0003_tabela_push,
  exists (select 1 from pg_policies where schemaname = 'public'
          and tablename = 'push_subscriptions' and policyname = 'own push_subscriptions') as m0003_politica_push,
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'tasks' and column_name = 'reminded_at') as m0003_tasks_reminded_at,
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'profiles' and column_name = 'onboarded_at') as m0003_profiles_onboarded_at,
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'profiles' and column_name = 'last_nudge_key') as m0005_last_nudge_key;
```

Tudo `true` = 0003 e 0005 aplicadas. Um `m0003_*` `false` = falta a 0003. `m0005_last_nudge_key` `false` = falta a 0005.

### 2. Gerar as chaves VAPID
No seu computador:

```bash
npx web-push generate-vapid-keys
```

Guarde a **Private Key** só na Vercel. Nunca a coloque no repositório nem em chats.

### 3. Variáveis de ambiente na Vercel

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public Key gerada no passo 2: 87 caracteres, começa com `B` |
| `VAPID_PRIVATE_KEY` | Private Key gerada no passo 2: 43 caracteres |
| `VAPID_SUBJECT` | `mailto:seu-email@exemplo.com` (com `mailto:` no começo) |
| `CRON_SECRET` | um texto aleatório longo (ex.: saída de `openssl rand -hex 32`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings > API Keys > secret / service_role |

A `SUPABASE_SERVICE_ROLE_KEY` ignora o RLS: use só na Vercel, sem prefixo `NEXT_PUBLIC_`.
Depois de salvar, faça um **Redeploy** (variáveis `NEXT_PUBLIC_*` entram no build). Cada variável precisa ter o ambiente **Production** marcado, e no redeploy desmarque *Use existing Build Cache*, se aparecer.
Se trocar o par de chaves VAPID, toda a inscrição antiga deixa de valer: cada aparelho precisa tocar em **Desativar** e depois em **Ativar lembretes**.

**Não use chaves do Supabase aqui.** `sb_publishable_…` e `sb_secret_…` são chaves do Supabase e não servem para VAPID. A chave pública VAPID é gerada pelo comando do passo 2 (87 caracteres); o navegador recusa qualquer outra coisa com `InvalidAccessError`.

### 4. Agendar o envio
Edite e rode `supabase/cron_reminders.sql` no SQL Editor (troque o domínio e o `CRON_SECRET`).

### 5. Testar
1. Abra o app publicado (no iPhone, pelo ícone da Tela de Início), vá em **Perfil > Ativar lembretes** e permita.
2. Toque em **Enviar teste**: a notificação deve chegar na hora. Se aparecer um erro, a mensagem diz a causa (tabela abaixo).
3. Crie uma tarefa para hoje: o aviso com o nome dela sai no próximo horário (9h, 12h, 15h, 18h ou 21h).
4. Crie uma tarefa para daqui a ~20 min com horário: ela deve avisar 15 min antes.
5. Confira o cron pelo terminal, sem colar o segredo no chat:

```bash
read -rs CRON_SECRET && export CRON_SECRET
curl -i -X POST "https://SEU-DOMINIO.vercel.app/api/cron/reminders" -H "Authorization: Bearer $CRON_SECRET"
```

| Resposta | Significa |
|---|---|
| `200` com `"ok":true` | Cron funcionando: segredo certo, chaves VAPID válidas e formando par, tabelas certas |
| `401` | `CRON_SECRET` diferente do que está no SQL do cron (ou na Vercel) |
| `503` `push not configured` | Falta uma das três variáveis, ou as chaves não são válidas ou não formam par. Passo 3 e redeploy |
| `500` `failed` | Falta `SUPABASE_SERVICE_ROLE_KEY`, ou falta a tabela da 0003. Veja os logs da Vercel (`[cron/reminders]`) |

Essa chamada roda o cron de verdade: se estiver num dos horários e houver tarefa pendente, o aviso chega no aparelho.

## Instalar no celular e no computador

- **iPhone (Safari):** Compartilhar > Adicionar à Tela de Início. Depois, **abra o Routine pelo ícone da Tela de Início**, não pelo Safari: só o app instalado recebe notificações no iPhone. Precisa de iOS 16.4 ou mais recente.
- **Chrome (computador):** ícone de instalar na barra de endereço, ou Perfil > Instalar app.
- **Chrome (Android):** Perfil > Instalar app, ou menu > Adicionar à tela inicial.

A instalação exige HTTPS (a Vercel já fornece) e funciona a partir do deploy, não do `npm run dev`.

### Notificações bloqueadas no iPhone
Se você tocou em "Não permitir", o iPhone não pergunta de novo. Vá em **Ajustes > Notificações > Routine** e ative **Permitir notificações**. Depois volte ao app e toque em **Ativar lembretes**.

## Mensagens de erro e o que fazer

As mensagens aparecem na própria tela de Perfil (e no onboarding).

| Mensagem | Causa | O que fazer |
|---|---|---|
| "A chave pública das notificações ... não é uma chave VAPID válida" (no card do Perfil) | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` ausente no build, ou com valor que não é a chave pública VAPID (ex.: de outro serviço) | Gerar o par (passo 2), colocar a pública na variável e fazer o redeploy |
| "O servidor não tem chaves VAPID válidas e formando par" (ao tocar em Enviar teste) | Uma das três variáveis ausente, com formato errado, ou pública e privada de pares diferentes | Passo 3 e redeploy |
| "O serviço de push recusou o envio: as chaves VAPID..." | As duas chaves não formam um par, ou o par mudou depois de ativar | Conferir as duas variáveis, redeploy, depois **Desativar** e **Ativar lembretes** |
| "A tabela de notificações não existe no Supabase" | migration 0003 não rodada | Rodar a `0003` |
| "O Supabase recusou salvar este aparelho (RLS...)" | policy de `push_subscriptions` diferente da migration 0003 | Conferir a policy |
| "Nenhum aparelho inscrito nesta conta" | a inscrição não foi salva no servidor | **Ativar lembretes** de novo |
| "A inscrição deste aparelho expirou" | o serviço de push removeu a inscrição | **Desativar** e **Ativar lembretes** |
| "O serviço de notificações demorou para iniciar" | service worker ainda não ativou | Fechar e abrir o app pelo ícone |
| "O serviço de push não respondeu (AbortError)" | app aberto fora da Tela de Início, ou o serviço da Apple não respondeu | Abrir pelo ícone da Tela de Início e tentar de novo |
| "Este navegador não suporta notificações" (no iPhone) | app aberto pelo Safari, ou iOS anterior a 16.4 | Abrir pelo ícone da Tela de Início |
| "Notificações bloqueadas" | permissão negada | Ajustes > Notificações > Routine |

Os detalhes técnicos de cada envio ficam nos **logs da Vercel**, com o prefixo `[push]`:
- status **401 ou 403**: chaves VAPID não conferem;
- status **404 ou 410**: o aparelho removeu a inscrição (o app apaga sozinho);
- outro status: veja a mensagem que vem junto.

## Problemas no cron

| Sintoma | Causa provável |
|---|---|
| `/api/cron/reminders` responde 401 | `CRON_SECRET` diferente entre Vercel e o SQL do cron |
| Responde 503 | Faltam `VAPID_PRIVATE_KEY` ou `VAPID_SUBJECT` |
| Responde 500 | Falta `SUPABASE_SERVICE_ROLE_KEY` ou a migration 0003 |
| Avisos de tarefas não chegam, os outros chegam | Migration 0005 não rodada (o log `[cron/reminders]` avisa) |
| Aviso no horário errado | Fuso do perfil diferente do dispositivo (Perfil > Fuso horário) |
| Teste não chega | Permissão bloqueada no navegador, ou iPhone sem o app instalado |
