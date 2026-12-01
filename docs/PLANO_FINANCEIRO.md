# Plano: aba Financeiro

Este documento é o prompt melhorado do pedido "uma aba de financeiro". Ele fixa o que será feito,
as regras de cálculo e os critérios de aceite. O código segue este plano; quando algo mudar, o plano
muda junto.

## 1. Pedido original, em termos precisos

- **Lançamentos:** cadastrar **entradas** e **saídas**, com descrição, valor, data, **categoria** e
  **forma de pagamento** (Pix, crédito, e as outras formas comuns).
- **Saídas parceladas (dívidas):** marcar que a compra é dívida, informar **em quantas vezes** (N) e a
  **parcela atual** (k).
- **Extras úteis:** tudo o que ajuda a ver para onde o dinheiro vai e o que já está comprometido.
- **Experiência:** fácil de usar e bonita, no mesmo sistema de vidro (Liquid Glass) do app.

## 2. Decisões

| Tema | Decisão | Por quê |
|---|---|---|
| Lugar na navegação | Aba **Financeiro** na barra inferior, entre Semana e Perfil (`/financeiro`) | É uma área de primeiro nível, como Semana |
| Valores | Centavos inteiros no banco (`amount_cents`), só em reais (BRL) | Sem erro de ponto flutuante |
| Formas de pagamento | Pix, Crédito, Débito, Dinheiro, Boleto, Transferência, Outro | As que você citou, mais as comuns |
| Categorias | Lista fixa por tipo (saída e entrada), definida no código | Simples de manter; sem tabela extra |
| Parcelado | `installments_total` (2 a 48) e `installment_current` (1 a N) | "Em quantas vezes" e "parcela atual" |
| Significado de k | As parcelas de 1 a k **já aconteceram** (pagas ou na fatura). Faltam N − k | É como a fatura mostra "3/10" |
| Mês da parcela | A parcela i cai no mês da compra + (i − 1) | Compra em março: 1ª parcela em março |
| Valor da parcela | `floor(total / N)`; a última parcela recebe o resto de centavos | A soma das parcelas é sempre o total |
| Fixo mensal | `recurring = true`: conta em todo mês a partir do mês do lançamento | Salário, aluguel, assinaturas |
| Parcelado × fixo | Não se combinam (um lançamento é um ou outro) | Evita regra ambígua |
| Lançamento de parcela | **Não** cria um lançamento por parcela; o plano gera a projeção | Evita duplicar a compra |
| Registrar parcela paga | Só avança k em 1 (até N) | Não mexe no valor nem no total |
| Offline | v1 **só online**; sem conexão, o formulário avisa que não salvou | A fila offline do app é para hábitos e tarefas |
| Fuso | "Hoje" e "mês atual" no fuso do perfil | Igual ao resto do app |
| Banco ainda não migrado | O Financeiro mostra um aviso com o nome da migração; o app segue funcionando | Mesmo padrão de `hasSchemaV2` |

## 3. Modelo de dados (migração `0006_financeiro.sql`)

Tabela `finance_entries`:

- `id`, `user_id` (dono, RLS), `kind` (`income` | `expense`), `description` (1 a 120), `amount_cents` (> 0).
- `category` (texto, validado no app), `payment_method` (uma das formas acima), `occurred_on` (data).
- `installments_total` e `installment_current`: ambos nulos, ou ambos preenchidos com 1 ≤ k ≤ N ≤ 48.
- `recurring` (padrão falso), `note` (até 500), `created_at`, `updated_at` (trigger).
- Regras no banco: parcelado só em saída; parcelado e fixo não se combinam.

## 4. Regras de cálculo (testadas em `tests/finance-*.test.ts`)

- **Ocorrências de um mês M:**
  - Simples: entra no mês da data.
  - Fixo: entra em todo mês ≥ mês da data.
  - Parcelado: a parcela i entra no mês `data + (i − 1)`, se 1 ≤ i ≤ N. Com i ≤ k está "feita"; com i > k, "a vencer".
- **Saldo do mês:** entradas − saídas, com todas as ocorrências do mês.
- **Comparativo:** saídas do mês contra o mês anterior, em %.
- **Dívidas em aberto:** planos com k < N. Restante = soma das parcelas i > k; próximo vencimento = mês de `data + k`.
- **Compromissos futuros:** saídas a vencer dos próximos 6 meses (parcelas pendentes e fixos), por mês.
- **Gastos por categoria e por forma de pagamento:** soma das saídas do mês, com percentual.
- **Leitura automática (até 3 frases):** variação das saídas, maior categoria, forma mais usada,
  parcelas a pagar, saldo negativo.

## 5. Telas

- `/financeiro?mes=AAAA-MM&tipo=todos|entradas|saidas`: painel do mês.
  1. Navegação de mês (anterior e próximo).
  2. Cartão de saldo (entradas, saídas e comparativo com o mês anterior).
  3. Compromissos dos próximos 6 meses (barras).
  4. Gastos por categoria (barras com %).
  5. Formas de pagamento (barra empilhada e legenda).
  6. Dívidas em aberto (total e link para a tela de dívidas).
  7. Leitura do mês.
  8. Lançamentos do mês, agrupados por dia, com filtro.
- `/financeiro/novo?tipo=saida|entrada`: formulário. Entrada/Saída em segmento; valor grande; categoria e
  forma de pagamento em chips com ícone; data; "Parcelado (dívida)" com N e k e prévia da parcela;
  "Repete todo mês"; observação.
- `/financeiro/[id]`: mesmo formulário, com excluir.
- `/financeiro/dividas`: planos em aberto, com restante, parcela k de N, término, progresso e o botão
  "Registrar parcela paga".
- Atalho no botão **+**: "Lançamento".

## 6. Fora da v1

Sincronização com banco (Open Finance), orçamento e metas por categoria, várias moedas, anexos de
comprovante, lembretes de vencimento, categorias personalizadas, uso offline.

## 7. Critérios de aceite

1. Criar entrada e saída; ver as duas no mês certo, com o saldo certo.
2. Saída parcelada de R$ 1.000,01 em 10x com k = 4: parcela de R$ 100,00, última de R$ 100,01;
   restam 6 parcelas e R$ 600,01.
3. Fixo de salário aparece em todo mês a partir do mês do lançamento.
4. "Registrar parcela paga" avança k e para em N.
5. Um usuário não vê lançamentos de outro (RLS).
6. `npm test`, `tsc`, `lint`, `check:ui`, `check:contrast`, `check:db` e `build` passam.
7. Telas revisadas no claro e no escuro, em 390 px, sem rolagem horizontal.

## 8. Deploy

Antes do merge, rode `supabase/migrations/0006_financeiro.sql` no Supabase (SQL Editor). Sem a
migração, o Financeiro mostra o aviso e o restante do app funciona normalmente.
