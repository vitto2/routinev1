# Sistema de design do Routine (v3, Liquid Glass)

Objetivo: **cada coisa tem um único jeito de aparecer.** Todo cartão é vidro com o mesmo raio, brilho
e respiro; todo ícone vem numa caixa de tamanho fixo; toda linha de lista tem a mesma altura e as
mesmas posições. Quem criar uma tela nova usa os componentes de `components/ui` e não escreve estilo
de card ou de ícone "na mão". A direção visual e as decisões estão em `docs/PLANO_V3.md`.

## Camadas

1. **Fundo aurora** (`.aurora`, em `app/globals.css`): manchas de luz fixas, atrás de tudo. É o que o
   vidro desfoca e reflete. Vem do `AppShell` (telas logadas) e do layout de login.
2. **Luz da rotina** (`LightField`, só na home): cada hábito em sequência acende uma mancha com a sua
   cor, e a intensidade cresce com os dias seguidos. No máximo quatro fontes, sem animação em loop.
3. **Vidro**: cartões, barra de navegação, folhas e diálogos.
4. **Conteúdo**: texto e números, sempre com contraste verificado (ver "Como conferir").

## Vidro (Liquid Glass)

- Receita única: classe `glass` (em `@layer components`). Fundo do card a **72%** no claro e **66%** no
  escuro, `blur(24px)`, `saturate(170%)`, linha de luz no topo da borda e sombra suave.
- `glass-interactive`: no hover e no toque, uma camada de brilho por cima (`background-image`), sem
  trocar o fundo. Não use `hover:bg-*` em vidro: o utilitário de fundo apaga o vidro.
- Tons de estado (sucesso, aviso, perigo) são vidro com um **gradiente de mesma cor** (`bg-gradient-to-br
  from-success/12 to-success/12`), não um `bg-success/10`, que também apagaria o vidro.
- **Sem refração SVG.** O filtro SVG dentro de `backdrop-filter` não tem suporte confiável no Safari do
  iPhone. O vidro usa só desfoque e saturação.
- Acessibilidade: "reduzir transparência" e navegadores sem `backdrop-filter` trocam o vidro por cartão
  sólido. "Aumentar contraste" põe borda forte. "Reduzir movimento" desliga as animações.

## Cores

Paleta nomeada, mapeada nos tokens de `app/globals.css`:

| Nome | Uso | Token |
|---|---|---|
| Lumen (claro) / Night (escuro) | fundo | `--background` |
| Ink / Moon | texto | `--foreground` |
| Iris | ação principal, aba ativa, foco, mapa de constância | `--primary` |
| Lagoon | conclusão, tendência para cima | `--success` |
| Ember | sequência (chama), alerta suave | `--warning` |
| Coral | erro e apagar | `--destructive` |

Cores de hábito e de pilar são escolhidas por quem usa. Os gráficos não criam paleta categórica: uma
série, uma cor.

## Tipografia

- **Títulos e cabeçalhos**: `font-display` (Bricolage Grotesque, com eixo óptico).
- **Interface e números de dados**: Geist, a sans do sistema.
- **Número de destaque** (o "47" do hero): na sans, `text-6xl`, sem `tabular-nums`. Número grande não
  usa figuras tabulares; elas são só para colunas que precisam alinhar.
- Escala: `text-xs` (12) · `text-sm` (14) · `text-base` (16) · `text-lg` (18) · `text-xl` (20) ·
  `text-2xl` (24) · `text-3xl` (30) · `text-6xl` (60, só o número do hero). Nada de `text-[11px]`.

## Escalas (as únicas permitidas)

| Item | Valores | Observação |
|---|---|---|
| Espaçamento | 4 · 8 · 12 · 16 · 24 · 32 px (`1 · 2 · 3 · 4 · 6 · 8`) | 16 px nas laterais da página; 24 px entre seções; 8 px entre linhas |
| Raio | controles `rounded-xl` (20 px) · cards `rounded-2xl` (25 px) · **hero e barra de navegação `rounded-3xl` (31 px)** · pílulas `rounded-full` | `rounded-3xl` só em `surface.tsx` (hero) e `BottomNav.tsx` (o check:ui confere) |
| Vidro | `glass` (card, dock, folha, diálogo); `inset` sem vidro, para grupos | uma receita só, em `surfaceVariants` |
| Texto | 12 · 14 · 16 · 18 · 20 · 24 · 30 · 60 px | 60 só no número do hero |
| Glifo do ícone | **14** (dentro de texto de 12 px) · **16** (botões e meta) · **20** (botões de ícone, caixas md) · **24** (caixas lg, botão +) · 32 (só selos do onboarding) | `size-3.5 · 4 · 5 · 6 · 8` |
| Caixa do ícone | **32** (glifo 16) · **40** (glifo 20) · **48** (glifo 24) · 64 (glifo 32, onboarding) | o glifo fica sempre centralizado |
| Alvo de toque | botões e links com **40 px** ou mais; botão só de ícone = 40 × 40; itens do dock com 56 px | principais (criar, entrar, sair) com 48 px (`size="lg"`) |
| Pontos de estado | 12 px (dia da faixa), 8 px (dia fora da agenda) | no hero e nas linhas de foco |

## Componentes (`components/ui`)

| Componente | Para quê | Anatomia |
|---|---|---|
| `Surface` / `surfaceVariants` | qualquer cartão | `tone`: card (vidro), hero (vidro com luz de cor), inset, success, warning, danger (vidro com tom), dashed · `padding`: md (16), row (16 × 12), none · `interactive` |
| `IconBadge` | ícone de item, de cartão, de estado | `size` sm/md/lg/xl · `tone` ou `accent` (cor do hábito, com contraste garantido) · sem ícone mostra um ponto |
| `ListRow` | linha de lista e de navegação | `[ícone] [título + detalhe] [ação ou seta]`, altura mínima 64, link inteiro com `href`; o detalhe quebra em até 2 linhas e nunca corta a palavra |
| `CardHeading` / `Panel` / `HeadingValue` | cabeçalho de cartão | `[ícone 40] [título + descrição] [destaque à direita]` |
| `SectionTitle` | título de seção | 12 px, caixa alta, contagem ou ação à direita |
| `StatTile` | número com legenda em grade | vidro interno (`bg-muted/60`); altura igualada pela grade |
| `Notice` | aviso, dica, erro e confirmação | `[ícone 32] [texto + ação]`; `role="alert"` para erro |
| `Chip` | opção em pílula (metas, atalhos de data, duração de pausa) | 40 px de altura; não selecionada com `bg-muted/70` |
| `Segmented` | escolha única em cartões (radiogroup) | altura mínima 56; ícone opcional acima do rótulo; setas do teclado movem a seleção; não selecionada com `bg-muted/70` |
| `IconButton` / `IconLink` | botão ou link só de ícone | 40 × 40, glifo 20, `label` obrigatório |
| `EmptyState` | lista vazia | selo 48 + título + ação |
| `PageHeader` | topo das telas internas | `[voltar 40] [título] [ação]` na mesma linha |
| `Button` | ação | `default` sólido (Iris) · `outline` vidro · `secondary` translúcido com blur · `ghost` |
| `Dialog` / `Sheet` | diálogo e folha | vidro, com a mesma borda de luz |
| `ConfirmDialog` | confirmar ação que apaga ou não se desfaz (arquivar, excluir, sair com dados pendentes) | diálogo de vidro com título, descrição, Cancelar e a ação; a ação destrutiva usa o tom de perigo. Nunca `window.confirm` |
| `BottomNav` | navegação principal | barra de vidro (`rounded-3xl`) com cinco itens de larguras iguais: Evolução, Hoje, Semana, Financeiro, Perfil. O botão + (`QuickAddSheet`) flutua no canto inferior direito, logo acima da barra. Evolução também marca Análise e Revisão |

## Evolução (home) e registro rápido (`components/evolution`)

- `FocusHero`: o hábito com mais dias seguidos. Número de 60 px, "desde" (data por extenso), faixa de
  14 dias, recorde e próximo marco. Sem interação: o check fica nas linhas.
- `FocusRow`: uma linha por hábito, com dias seguidos (ou semanas, na cota), "desde", recorde e o
  check de hoje. Hábito de quantidade ou tempo mostra o progresso e o botão de incremento. Usa a mesma
  fila offline da tela Hoje, e ao gravar o servidor revalida a home (a sequência atualiza sozinha).
  Hábito que não é de hoje não tem check: a linha diz "não programado hoje" e o espaço do controle fica vazio, para alinhar as colunas.
- `StripDots`: o estado de cada dia pela forma. Feito = círculo cheio · parcial = anel com leve
  preenchimento · não feito = anel · hoje em aberto = anel tracejado · sem programação = traço. A cor
  reforça; o `title` e o `aria-label` dizem o estado.
- `ConsistencyHeatmap`: 12 semanas, uma célula por dia, escala sequencial de **uma cor** (Iris, 0 a 4),
  legenda "Menos → Mais", dica por célula e tabela equivalente para leitor de tela.
- `LightField`: a luz da rotina. Ver "Camadas".

## Gráficos

Regras de `components/progress/BarChart.tsx` (base de todos os gráficos de barra):

- Barra de **até 24 px**, ponta arredondada de 4 px (`rounded-t-sm`) e base reta, crescendo da linha
  de base.
- Grade só com **linhas sólidas e finas** (`bg-border`). Nada tracejado.
- **Rótulo de valor só na barra atual e na melhor.** O resto fica na dica e na tabela.
- Cada coluna inteira é a área de toque e tem dica ao passar o mouse **e ao receber foco** (toque
  também).
- Período em andamento: barra esmaecida (`bg-primary/35`), sem contorno. A legenda diz "esmaecida", que vale nos dois temas (no escuro a barra fica mais escura, não mais clara). Contorno é separação, e a
  separação é um espaço de 2 px, não uma linha.
- Rótulos do eixo centralizados na coluna, sem cortar. Com muitas colunas, só alguns rótulos aparecem.
- Tabela equivalente para leitor de tela, **dentro de um `div className="sr-only"`** (ver armadilhas).

## Armadilhas que já custaram caro

- **Animação de entrada com `fill-mode: both`** deixa um `transform` residual no elemento. Isso faz um
  filho `position: fixed` se posicionar em relação a ele, não à tela. Use `backwards` (já é o padrão de
  `.animate-rise` e `.page-enter`).
- **`sr-only` direto numa `<table>`** estoura a largura da tela: a tabela ignora a largura de 1 px quando
  as células têm `nowrap`. Envolva a tabela num `div` com `sr-only`.
- **`capitalize` (CSS)** põe maiúscula em todas as palavras ("1 De Dezembro"). Use `formatLongDate`
  (`lib/dates/long.ts`), que deixa só a primeira letra maiúscula.
- **`tabular-nums` em número de destaque** faz `121` parecer solto. Só em colunas.
- **`bg-*` junto de `glass`** no mesmo elemento: o fundo do utilitário apaga o vidro.
- **Números com unidade** ("63 dias") precisam de espaço não-separável (` `) para não quebrar a
  unidade para a linha de baixo.

- **Branco sobre o vidro**: `bg-card` e `bg-background/xx` são quase brancos no claro. Sobre o vidro, a opção não selecionada some e parece um quadrado branco. Use `bg-muted/70`.
- **Preposição com plural**: "às terças", "aos sábados". Use `WEEKDAY_AT` (`lib/dates`), e não `às ${WEEKDAY_PLURAL[...]}`: sábado e domingo pedem "aos".
- **`truncate` no detalhe** corta no meio da palavra ("nos dias qu…"). Detalhe usa `line-clamp-2`; `truncate` só no título de uma linha.
- **Número no JSX** sai com ponto (`2.4`). Use `formatNumber` (pt-BR, vírgula decimal).

## Financeiro (`components/finance`)

- Dinheiro é **centavos inteiros** no banco e no código. Exiba com `formatBRL` (ou `formatBRLCompact`, para
  rótulo de gráfico); leia o que a pessoa digita com `parseBRL`. Nunca faça conta com float.
- Categorias e formas de pagamento vêm de `lib/finance/catalog.ts` (ícone e tom). As barras de valor usam
  `TONE_BAR`, para o gráfico e a lista usarem a mesma cor.
- Só o mês em destaque mostra o valor em cima da barra; o total dos meses fica embaixo, em texto.
- Compra parcelada e gasto fixo não se misturam, e a parcela não vira um lançamento novo: a projeção sai
  do plano (`lib/finance/installments.ts` e `summary.ts`). Regras em `docs/PLANO_FINANCEIRO.md`.
- Contas pendentes: vencida = vermelho (texto e superfície de perigo); vence em até 7 dias = âmbar; o resto é
  neutro. Uma conta vencida não some sem ser paga, encerrada ou excluída. Regras em `docs/PLANO_CONTAS.md`.
- Pagar uma conta cria uma saída no Financeiro; desfazer apaga essa saída. O pagamento e a saída andam juntos:
  apagar a saída desfaz o pagamento, e o banco garante uma só cobrança por conta e mês.

## Como conferir

- `npm run check:ui`: ícones na escala, sem tamanhos soltos, `rounded-3xl` só em `surface.tsx` e
  `BottomNav.tsx`, e sem cards escritos à mão.
- `npm run check:contrast`: contraste AA nos dois temas. Inclui o texto **sobre o vidro**, no pior caso:
  a mancha mais forte do fundo aurora atrás do cartão a 72% (claro) ou 66% (escuro).
- No navegador: abra cada tela em 360, 390 e 430 px, nos temas claro e escuro. Meça `scrollWidth` e
  confirme que é igual à largura da tela (nada de rolagem horizontal). Os elementos têm `data-ui`
  (`icon-badge`, `icon-button`, `check`, `list-row`, `habit-row`, `task-row`, `focus-row`, `focus-hero`,
  `bar-chart`, `heatmap-card`, `surface`, `period-summary`) para medição automática.

- Captura em dev: abra em `http://localhost:<porta>`, não em `127.0.0.1`. O Next 16 bloqueia recursos de dev de outra origem, e a página fica sem hidratar (os botões não respondem).

## Ao criar uma tela ou componente novo

1. Precisa de um cartão? `Surface` (ou `surfaceVariants` num link/botão). Não escreva `bg-card` com
   `border` à mão.
2. Precisa de um ícone? `IconBadge`; em botão, `IconButton`.
3. É uma lista? `ListRow`; um cartão de configuração? `Panel`.
4. Um aviso? `Notice`. Uma opção em pílula? `Chip`.
5. Um gráfico? Siga "Gráficos" e coloque a tabela de apoio num `div sr-only`.
6. Rodou `npm run check:ui` e `npm run check:contrast`, abriu em 390 px nos dois temas e mediu a
   rolagem horizontal? Pronto.
7. Ação que apaga ou não se desfaz? `ConfirmDialog`, nunca `window.confirm`.
8. Opção não selecionada? `bg-muted/70`, nunca branco.
