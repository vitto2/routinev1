# Plano: contas pendentes e rolagem lateral no Financeiro

Este documento é o prompt melhorado do pedido "cadastrar as contas pendentes e mostrá-las no Financeiro,
e corrigir a rolagem lateral da página". O código segue este plano; quando algo mudar, o plano muda junto.

## 1. Pedido, em termos precisos

- **Cadastrar contas**: fixas (todo mês, como luz, água e internet) e avulsas (uma vez só, como IPVA).
  Cada conta tem nome, valor previsto, vencimento, categoria e forma de pagamento padrão.
- **Mostrar as pendentes na página principal do Financeiro**: vencidas e do mês atual, até serem pagas.
  Nada pode sumir sem ter sido pago. É isso que evita esquecer uma conta.
- **Pagar com um toque**: o pagamento registra uma saída no Financeiro (com o valor pago e a data) e tira a
  conta da lista. Dá para desfazer.
- **Bug**: na página do Financeiro, a tela rola para o lado. Validar e corrigir.

## 2. Rolagem lateral: validação

**Testado** (Chromium, emulação de celular): `/financeiro`, `/financeiro/novo`, `/financeiro/dividas` e
`/financeiro/[id]` de uma compra parcelada, em 320, 360, 375, 390, 430 e 768 px, no claro e no escuro. Com
dados normais e com dados extremos: descrição de 120 caracteres sem espaço, valor de R$ 9.999.999,99 e 120
lançamentos.

**Resultado**: em nenhum caso algum elemento passou da largura da tela. A página ficou sempre com a
largura exata da tela (`scrollWidth` igual a `clientWidth`).

**Limite**: o WebKit (motor do Safari) não está instalado neste ambiente. Por isso não foi possível
reproduzir no Safari. Se o problema existir só no iPhone, a causa não foi identificada.

**Correção preventiva**: a área de conteúdo (`main`) passa a cortar, com `overflow-x: clip` (com fallback
`hidden`), o que for mais largo que a tela. Assim, um elemento largo nunca cria rolagem lateral. A
confirmação final é no iPhone, depois do deploy.

## 3. Decisões

| Tema | Decisão | Por quê |
|---|---|---|
| Tipos de conta | **Todo mês** (dia do vencimento e mês de início) ou **Uma vez** (data do vencimento) | Cobre luz e IPVA com o mesmo formulário |
| Vencimento mensal | Dia 1 a 31, limitado ao último dia do mês (dia 31 em fevereiro vira 28 ou 29) | Conta de luz não some em fevereiro |
| Pendência | Conta sem pagamento para o mesmo período (mês) | Um pagamento por conta e mês, sem ambiguidade |
| Pagar | Cria uma **saída** no Financeiro (categoria, forma e valor da conta) e um registro de pagamento ligado a ela | O painel de saídas, as categorias e as formas continuam certos sem contar duas vezes |
| Valor pago | Pode ser diferente do previsto (luz varia); o valor pago é o do lançamento | O previsto só serve para planejar |
| Desfazer | Apagar a saída criada. O registro de pagamento some junto (cascata) e a conta volta a pendente | Uma ação só, sem estado parcial |
| Atraso | Mensal: aparece por até 12 meses depois do vencimento. Avulsa: aparece até ser paga ou excluída | Uma conta antiga esquecida continua visível |
| Painel principal | O cartão "Contas pendentes" mostra **sempre** o agora (independe do mês da navegação) | O que importa é o que vence, não o mês que você está olhando |
| Ordem | Pelo vencimento, do mais antigo para o mais novo (vencidas primeiro) | Quem está atrasado aparece no topo |
| Vence logo | Vencimento de hoje até 7 dias | Aviso antes de vencer |
| Projeção | Contas pendentes entram em "Próximos 6 meses" no mês a que pertencem | O gráfico mostra o que já está comprometido |
| Encerrar | Conta mensal pode ser encerrada: deixa de gerar pendências e projeções. O histórico continua | Conta cancelada não vira pendência |
| Excluir | Apaga a conta e os registros de pagamento. As saídas já criadas continuam no histórico | Não se perde dinheiro já gasto |
| Categoria | "Contas" passa a se chamar "Serviços" (a chave `bills` não muda) | Evitar confusão com a nova área "Contas" |
| Offline | Não suportado na v1 (como o restante do Financeiro) | O aviso de erro diz que não salvou |
| Banco | Migração `0007_contas_pendentes.sql`, idempotente. Sem ela, o cartão mostra um aviso e o resto segue normal | Mesmo padrão da 0006 |

## 4. Modelo de dados (migração `0007_contas_pendentes.sql`)

**`finance_bills`** (a conta):
- `id`, `user_id` (dono, RLS), `description` (1 a 120), `amount_cents` (1 a 1 bilhão), `category`,
  `payment_method` (mesmas formas do Financeiro).
- `kind`: `monthly` ou `once`.
- Conta mensal: `due_day` (1 a 31) e `start_month` (AAAA-MM). Conta avulsa: `due_on` (data).
- `active` (falso quando encerrada), `note` (até 500), `created_at`, `updated_at`.
- Regra no banco: mensal tem `due_day` e `start_month` e não tem `due_on`; avulsa tem `due_on` e não tem os
  outros dois.

**`finance_bill_payments`** (o pagamento de uma conta em um período):
- `id`, `user_id` (RLS), `bill_id` (cascata da conta), `period` (AAAA-MM do vencimento),
  `entry_id` (a saída criada; único; cascata: apagar a saída desfaz o pagamento).
- Único por (`bill_id`, `period`): não existe dois pagamentos para o mesmo período.

**`finance_entries`** não muda. A saída criada ao pagar é um lançamento comum.

## 5. Regras (testadas em `tests/finance-bills*.test.ts`)

- **Período e vencimento**: conta mensal tem uma ocorrência por mês, a partir de `start_month`, com vencimento
  em `due_day` (limitado ao último dia do mês). Conta avulsa tem uma ocorrência, no mês de `due_on`.
- **Pendente**: ocorrência sem pagamento para o período. **Vencida**: pendente com vencimento antes de hoje.
  **Vence logo**: pendente com vencimento entre hoje e hoje + 7 dias. "Hoje" é o dia no fuso do perfil.
- **Lista de pendentes** (cartão principal): ocorrências pendentes do mês atual, mais as vencidas de meses
  anteriores (mensal: até 12 meses; avulsa: sem limite). Meses futuros não entram na lista.
- **Total pendente do mês** (linha da faixa de saldo): pendentes do mês selecionado.
- **Projeção dos próximos 6 meses**: saídas de lançamentos mais contas pendentes de cada mês (contas pagas já
  estão nos lançamentos, então não contam duas vezes).
- **Leitura do mês**: se houver contas vencidas, uma frase com o total ("Há R$ X em contas vencidas.").
- **Pagar**: a data do pagamento define o mês da saída. O vencimento define o período da conta. Um período só
  pode ser pago uma vez. Só é aceito período que faz parte da conta (mensal: a partir de `start_month`; avulsa:
  o mês de `due_on`).
- **Editar valor** de uma conta mexe só nos períodos ainda não pagos. Os pagos mantêm o valor do lançamento.

## 6. Telas

- **`/financeiro`** (página principal). Ordem:
  1. Cabeçalho com "Novo".
  2. **Cartão "Contas pendentes"**: total em aberto e quantidade, vencidas em vermelho, vence logo em âmbar.
     Até 4 linhas, cada uma com nome, situação do vencimento, valor e botão **Pagar**. Link "Ver todas" e
     "Gerenciar contas". Sem contas: convite para cadastrar. Tudo pago: aviso de "Tudo em dia".
  3. Navegação de mês e faixa de saldo (com "Ainda a pagar neste mês").
  4. Leitura, projeção, categorias, formas de pagamento, dívidas e lançamentos, como antes.
- **`/financeiro/contas`**: "Pendentes" (com Pagar), "Pagas neste mês" (com Desfazer) e "Suas contas" (lista
  de contas ativas, toque para editar). Sem contas: estado vazio com "Cadastrar conta".
- **`/financeiro/contas/nova`** e **`/financeiro/contas/[id]`**: formulário com nome, valor, tipo (Todo mês ou
  Uma vez), dia do vencimento e mês de início (mensal) ou data (avulsa), categoria, forma padrão e observação.
  Na edição: **Encerrar** (mensal, com confirmação) e **Excluir** (com confirmação).
- **Botão +**: opção "Conta" leva ao formulário de conta.
- **Diálogo "Pagar"**: valor (preenchido com o previsto), data (hoje por padrão) e forma (padrão da conta).
  Confirmar cria a saída. Um aviso "Conta paga" traz **Desfazer**.

## 7. Fora da v1

Lembretes por notificação ou Atalho do iPhone, pagamento parcial, conta com valor variável por mês
(o valor é um só por conta), débito automático, anexos de boleto, offline.

## 8. Critérios de aceite

1. Cadastrar uma conta mensal (dia 10) e uma avulsa (vencida há 3 dias): as duas aparecem no cartão da
   página principal, com a situação certa.
2. Pagar a conta mensal: ela sai do cartão, aparece em "Pagas neste mês" e vira uma saída do mês da data
   de pagamento. Desfazer: volta a aparecer como pendente e a saída some.
3. Conta mensal de 31 de janeiro: em fevereiro vence dia 28 (ou 29 em ano bissexto).
4. Conta encerrada não aparece no cartão nem na projeção. Conta excluída some, e as saídas já criadas continuam.
5. Projeção dos próximos 6 meses inclui as contas pendentes de cada mês, sem contar as já pagas duas vezes.
6. Um usuário não vê contas de outro (RLS nas duas tabelas).
7. `npm test`, `tsc`, `lint`, `check:ui`, `check:contrast`, `check:db` (com a 0007) e `build` passam.
8. Telas revisadas em 360 e 390 px, claro e escuro, sem rolagem lateral e sem texto cortado.

## 9. Deploy

Antes de depender do recurso, rode `supabase/migrations/0007_contas_pendentes.sql` no SQL Editor do
Supabase. Sem ela, o cartão "Contas pendentes" mostra um aviso e o restante do Financeiro segue normal.
