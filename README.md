# Routine

App de rotina, hábitos e consistência pessoal. Mobile-first, instalável (PWA), em português.
Feito para você manter a **consistência**, não para acumular uma lista de tarefas.

## O que o app faz

- **Hábitos** de marcar, de quantidade (ml, páginas...), de tempo (min) e de evitar, com frequência
  flexível: todo dia, dias da semana, X vezes por semana, data específica ou a cada N dias.
- **Pilares** (áreas da vida), **tarefas** com data, hora e prioridade, e **rotinas** (manhã, tarde, noite).
- **Evolução** (a tela principal): há quantos dias seguidos você está focado em cada hábito, desde quando,
  o recorde e o próximo marco; a constância dos últimos 7, 30 ou 60 dias comparada ao período anterior;
  a evolução semanal, um mapa das últimas 12 semanas e uma leitura do período. O check de hoje fica na lista.
- **Hoje** (registro de hábitos e tarefas, tudo em 1 toque), **Semana**, **análise completa** (padrão por
  dia da semana, tarefas e cada hábito), **calendário mensal** e **revisão semanal**.
- **Sequências** 🔥 e mensagens de marco, **desafios** de 21/30/66/90 dias, **pausa/férias** que não
  quebra a sequência, notas por dia, edição de dias passados e **Desfazer**.
- **Avisos no iPhone** pelo app Atalhos (tarefas pendentes com os nomes, nos horários que você escolher),
  **marcar offline**, **exportar CSV**, tema claro/escuro.
- **Financeiro**: entradas e saídas com categoria e forma de pagamento (Pix, crédito, débito e outras),
  compras **parceladas** (dívidas, com a parcela atual e o que falta), gastos **fixos** mensais, saldo do
  mês, projeção dos próximos 6 meses e uma leitura automática do período.
- **Contas pendentes**: cadastre contas fixas (todo mês) e avulsas. O Financeiro mostra o que está por pagar e
  o que venceu, até ser pago. Pagar com um toque vira uma saída; dá para desfazer.
- **Inventários** (botão **+** > Ler código > **Iniciar inventário**). Dá para dar um nome ao inventário (o padrão é a data e a hora) e trocar depois pelo lápis no topo; a data de criação fica guardada e aparece na lista. A câmera só abre depois de **Começar leitura**.
  Cada código é **salvo assim que é lido** (sem internet, fica no aparelho até a conexão voltar), com bipe, vibração
  (no Android; o Safari do iPhone não vibra) e confirmação verde. Um código só conta depois de ser lido duas vezes
  seguidas; os formatos aceitos são códigos de barras lineares comuns e QR. Código lido por engano sai pela lixeira, e
  também dá para digitar um código. **Pausar** guarda o inventário para continuar depois (**Continuar leitura**);
  **Reabrir para editar** libera um inventário encerrado; **Encerrar** deixa só leitura, e **Exportar e
  compartilhar** envia a lista inteira em CSV. **Apagar inventário** apaga de vez, com os códigos: se houver códigos, antes abre o compartilhamento do arquivo (ou o download, no computador), e o inventário só é apagado depois disso. Não apaga enquanto houver código sem envio. **Tirar foto** salva no celular um quadro da câmera (a imagem inteira,
  não só o recorte); a foto não vai para o banco.
  A faixa de leitura pode ser arrastada e redimensionada pelos cantos, para ficar do tamanho do código.
- Login com **email e senha** e, opcionalmente, com **Google**.

## Stack

Next.js 16 (App Router, `proxy.ts`) · React 19 · TypeScript · Tailwind v4 · shadcn/ui sobre Base UI ·
Supabase (Postgres, Auth, RLS) · Vercel.

## Como rodar

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, rode as migrations de `supabase/migrations/`, **nesta ordem**:
   `0001_init.sql`, `0002_rls.sql`, `0003_onboarding_push.sql`, `0004_v2.sql`, `0005_pending_nudges.sql`,
   `0006_financeiro.sql`, `0007_contas_pendentes.sql`, `0008_banco.sql`, `0009_banco_desconexao.sql`,
   `0010_inventarios.sql`, `0011_inventario_pausa.sql`.
   O app abre sem a `0004`, mas rotinas, desafios, lembrete por hábito e revisão semanal só aparecem depois dela.
   Sem a `0003`, o onboarding não aparece. Os avisos pelo iPhone não precisam de migration.
   Sem a `0006`, a aba Financeiro mostra um aviso e o restante do app segue normal.
   Sem a `0007`, o cartão de contas pendentes mostra um aviso e o restante do Financeiro segue normal.
   Sem a `0008`, o cartão Banco e as telas Banco e Revisar mostram um aviso; o restante do Financeiro segue normal.
   Sem a `0009`, desconectar a conta ainda apaga também as transações já lançadas, como na versão anterior.
   Sem a `0010`, a tela Inventários mostra um aviso; a leitura de código segue normal.
   Sem a `0011`, o botão Pausar inventário dá erro; o restante do inventário segue normal.
3. Copie `.env.local.example` para `.env.local` e preencha (veja a tabela abaixo).
4. Instale e rode:

```bash
npm install
npm run dev
```

5. Abra `http://localhost:3000` e crie uma conta em `/signup`.

Passo a passo ilustrado do Supabase: `docs/TUTORIAL_SUPABASE.pdf`.

## Variáveis de ambiente

| Variável | Onde | Obrigatória | Para quê |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | local e Vercel | sim | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | local e Vercel | sim | chave pública ("publishable") do Supabase |
| `ATALHO_SEGREDO` | só Vercel | para os avisos pelo iPhone | assina os links pessoais (32+ caracteres) |
| `SUPABASE_SERVICE_ROLE_KEY` | só Vercel | para os avisos pelo iPhone | o atalho lê as pendências de cada usuário; **ignora RLS, nunca commitar** |
| `NEXT_PUBLIC_GOOGLE_AUTH` | Vercel | para Google | `true` mostra o botão do Google |
| `PLUGGY_CLIENT_ID` | só Vercel | para importar o Nubank | credencial do Meu Pluggy (Financeiro > Banco) |
| `PLUGGY_CLIENT_SECRET` | só Vercel | para importar o Nubank | segredo do Meu Pluggy; **vale 180 dias e nunca vai para o navegador**; depois de trocar, faça um novo deploy |

Variáveis `NEXT_PUBLIC_*` entram no build: depois de mudar, faça um novo deploy.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `start` | desenvolvimento, build de produção, servidor de produção |
| `npm run lint` | ESLint |
| `npm test` | testes unitários (regras de pontuação, sequência, pausa, desafios, fila offline, CSV, inventário, leitura de código...) |
| `npm run check:contrast` | confere o contraste (WCAG AA) de todas as cores nos temas claro e escuro |
| `npm run check:ui` | confere o padrão visual do código (ícones na escala 14/16/20/24, sem tamanhos soltos, sem cards escritos à mão). Regras em `docs/DESIGN.md` |
| `npm run check:db` | roda as migrations num Postgres em memória e testa triggers, RLS entre dois usuários e se `types/database.types.ts` bate com o banco. **Não toca no seu Supabase.** |

Antes de subir mudanças: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run check:contrast`,
`npm run check:ui`, `npm run check:db` e `npm run build`.

## Documentação

| Arquivo | Assunto |
|---|---|
| `docs/PLAN.md` | plano técnico original (arquitetura, schema, regras) |
| `docs/PLANO_V2.md` | as 14 funcionalidades da V2, decisões e limitações |
| `docs/PLANO_V3.md` | evolução na home e visual Liquid Glass: pedido, pesquisa, decisões e verificação |
| `docs/PLANO_FINANCEIRO.md` | aba Financeiro: pedido melhorado, regras de parcelas e projeção, critérios de aceite |
| `docs/DESIGN.md` | sistema de design: vidro (Liquid Glass), escalas, componentes, gráficos e armadilhas |
| `docs/NOTIFICACOES.md` | configurar os avisos pelo atalho do iPhone |
| `docs/GOOGLE_LOGIN.md` | configurar o login com Google |
| `docs/OFFLINE.md` | como funciona a marcação offline e como testar |
| `docs/TESTES_MANUAIS.md` | roteiro para validar tudo com sua conta e seu celular |

## Estrutura

- `app/(auth)` login e cadastro · `app/(app)` área logada (Evolução em `/`, Hoje, Semana, Progresso, Perfil, Hábitos, Pilares, Rotinas, Revisão) · `app/api` atalho de pendências e exportação
- `components/ui` sistema de design em vidro (Surface, IconBadge, ListRow, Panel, Notice, Chip...) · `components/evolution` a home de evolução (hero, dias focados, mapa) · `lib/actions` mutações (Server Actions) · `lib/data` leituras · `lib/offline` fila de marcações offline · `lib/scanner` leitura de código (câmera, confirmação, bipe, foto) · `lib/inventory` estados e lista do inventário
- `lib/scheduling`, `lib/scoring`, `lib/dates`, `lib/progress` regras de negócio (funções puras, testadas). Na home: `lib/progress/focus.ts` (dias focados), `lib/progress/evolution.ts` (constância) e `lib/progress/home.ts` (modelo da tela)
- `supabase/migrations` schema, RLS e evoluções · `scripts` verificações · `tests` testes · `public/sw.js` service worker

## Regras que não podem ser quebradas

- **Datas de negócio são `AAAA-MM-DD` no fuso do perfil**, nunca derivadas do `now()` do servidor.
- **Agendas são temporais** (`habit_schedules` com `start_date`/`end_date`): editar a frequência fecha a
  linha antiga e cria outra; arquivar e pausar são "buracos" na agenda. O histórico nunca é reescrito.
- **Registros são estados absolutos** ("concluído = sim"), nunca "alternar" ou "somar": é o que torna
  desfazer, reenviar e a fila offline seguros.
- **Inventário grava na hora**: cada código vai para o banco quando é lido, não ao encerrar. Encerrar só acontece com a fila vazia.
- **RLS ligado em todas as tabelas.** Nova tabela = nova policy + teste em `scripts/check-db.mjs`.
- **Segredos** (`SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`) só no servidor/Vercel.
  Nunca em código, commit ou conversa. `.env.local` está no `.gitignore`.
- **Sequências e "desde" vêm dos registros**: `computeStreak` calcula tudo (testado). A home não guarda
  contagem própria, então não há como ela divergir da tela Hoje.
