# Plano V3: Evolução na home e visual Liquid Glass

## 1. Pedido, reescrito

O pedido original era: repaginar funcionalidades e visual, com estilo glass do iPhone (iOS 27),
tornar mais fácil concluir as metas, recriar a UI e transformar a página principal no painel de
evolução. A versão reescrita, que é o que este plano cumpre:

1. **Home = Evolução.** A primeira tela mostra, para cada hábito, **há quantos dias seguidos você
   está focado nele**, desde quando, e qual foi o seu recorde. Também mostra a constância dos
   últimos 7, 30 ou 60 dias comparada ao período anterior, a evolução semanal, um mapa dos últimos
   84 dias e o próximo marco de cada meta.
2. **Registro continua.** A aba Hoje (hábitos, tarefas e atrasadas) não sai. Na home, cada hábito
   tem um check para marcar o dia sem trocar de tela.
3. **Visual Liquid Glass.** Superfícies translúcidas com desfoque e saturação sobre um fundo de luz,
   bordas com brilho, navegação flutuante, modo claro e escuro, e respeito a "reduzir transparência"
   e a "reduzir movimento".
4. **Sem migration.** Tudo sai dos registros que já existem. Você não precisa rodar SQL novo.
5. **Critérios de aceite.** `tsc`, `lint`, `test`, `check:contrast`, `check:ui`, `check:db` e `build`
   passam. Sequências e datas são calculadas com testes. As telas cabem em 360, 390 e 430 px sem
   rolagem horizontal.

## 2. Pesquisa de referências

- **Liquid Glass no iOS 27.** A evolução é de refinamento, não de reescrita. A MacRumors descreve
  mudanças de [Liquid Glass no iOS 27](https://macrumors.com/2026/06/10/how-liquid-glass-is-changing-in-ios-27).
  A Tom's Guide compara com o iOS 26 e nota a opção *tinted* mais visível no beta, em
  [iOS 27 com Liquid Glass refinado](https://www.tomsguide.com/phones/iphones/ios-27-has-a-bunch-of-changes-including-a-refined-liquid-glass-design-but-how-much-has-changed-from-ios-26).
  A Digital Trends relata que o iOS 27 deixa a pessoa ajustar a translucidez, em
  [Apple tornou o Liquid Glass ajustável](https://www.digitaltrends.com/computing/apple-made-liquid-glass-adjustable-which-says-plenty-about-liquid-glass/).
  Conclusão: a ideia é o vidro sobre o conteúdo, não sobre o texto. Ajustes de transparência são
  esperados pelo usuário.
- **Diretrizes da Apple.** A
  [documentação de materiais](https://developer.apple.com/design/human-interface-guidelines/materials.md)
  e o guia de [adoção do Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass.md)
  recomendam Liquid Glass para controles e navegação flutuando sobre o conteúdo, e materiais
  padrão para a camada de conteúdo. Pedem cores de primeiro plano vibrantes e a checagem com
  os ajustes de acessibilidade. Adotamos isso: o vidro fica na navegação, nos cartões e nos
  controles. O conteúdo principal (números e texto) fica sobre superfícies de alto contraste.
- **Apps de hábitos.** O [The Sweet Setup](https://thesweetsetup.com/apps/best-habit-tracking-app-ios/)
  coloca a contagem de dias seguidos ao lado de cada hábito. As estatísticas mostram a maior
  sequência, a taxa de conclusão e gráficos de histórico. O Dayrise traz uma página por hábito com
  calendário mensal, taxa, melhor sequência e total de dias. As avaliações negativas mais fortes
  apontam sequências **erradas ou sumidas**. Por isso a lógica de sequência tem testes próprios.
- **Implementação na web.** Os tutoriais convergem em três blocos: fundo translúcido com
  `backdrop-filter`, brilho de borda com sombras internas e um fallback sólido. O filtro SVG de
  refração dentro do `backdrop-filter` não tem suporte confiável em todos os navegadores
  (em especial no Safari do iPhone), então **não é usado**. Ver
  [LogRocket](https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/) e
  [Fábio Leal (DEV)](https://dev.to/fabiosleal/how-to-create-the-apple-liquid-glass-effect-with-css-and-svg-2o06).

## 3. Direção de design

**Assunto:** rotina pessoal, em português, para um iPhone (PWA). **Público:** uma pessoa criando
hábitos que quer provas de evolução. **Trabalho da home:** mostrar há quantos dias você está
focado em cada meta e se está melhorando.

**Sinal visual (a marca do app): "Luz da rotina".** O fundo é uma luz viva. Cada hábito em
sequência acende uma mancha com a sua própria cor, e a intensidade cresce com os dias seguidos.
Quando a sequência quebra, a luz apaga. O vidro dos cartões refrata essa luz. É o único efeito
que muda com os dados, e o resto da tela fica quieto.

**Paleta (5 valores nomeados, em `app/globals.css`):**

| Nome | Hex aprox. | Uso |
|---|---|---|
| Lumen | `#EEF0FB` | fundo claro |
| Ink | `#171430` | texto claro |
| Iris | `#5145E6` | ação principal, foco, aba ativa |
| Lagoon | `#0E8F80` (texto) | conclusão, evolução para cima |
| Ember | `#B4520F` (texto) | sequência e alerta suave |
| Night | `#0D0B1F` | fundo escuro |

Cores de hábito continuam escolhidas por você. Não há paleta categórica nova nos gráficos: o
gráfico semanal e o mapa usam só a cor primária, em tons do mais claro ao mais escuro.

**Tipografia:** Bricolage Grotesque para títulos e cabeçalhos, e Geist (a sans do sistema) para o texto
de interface e para os números de dados. O "47" do foco fica na sans, porque a regra de gráficos do
skill de dataviz proíbe fonte display em número de destaque. A personalidade tipográfica fica nos títulos.

**Layout (mobile first, 390 px):**

```
┌──────────────────────────────┐
│ Sexta, 1 de dezembro          │
│ Boa noite, Ana.               │
│ ╭──────────────────────────╮ │
│ │ FOCO MAIS LONGO           │ │   <- hero de vidro
│ │ 47        dias seguidos   │ │      número grande
│ │ Ler · desde 15 out        │ │
│ │ ● ● ○ ● ● ● ◌  (14 dias)  │ │      estados por forma, não só cor
│ │ Próximo marco: 66 dias    │ │
│ ╰──────────────────────────╯ │
│ [ 7 dias | 30 dias | 60 dias ]│  <- período
│ ╭────────╮ ╭────────╮        │
│ │ 78%    │ │ +12 pts│        │   <- constância e comparação
│ ╰────────╯ ╰────────╯        │
│ Dias focados                  │
│ ◉ Ler        47 dias     ○   │  <- linha com check de hoje
│ ◉ Corrida     6 dias     ●   │
│ Evolução semanal (12 semanas) │
│ Constância (84 dias)          │
│ Metas e desafios              │
│ Calendário · Revisão · Análise│
└──────────────────────────────┘
  [Evolução] [Hoje] (+) [Semana] [Perfil]     <- barra flutuante de vidro
```

**Regras de forma:**
- Os estados do dia são formas diferentes: feito (círculo cheio), não feito (anel), em aberto
  (anel tracejado) e não programado (traço). A cor reforça, não substitui.
- Gráficos têm um só série, então não há legenda. Cada barra e cada célula têm dica ao passar o
  mouse ou ao receber foco, e uma tabela de apoio para leitor de tela.
- Movimento: só as transições de entrada e o pulso ao concluir. Nada animado em loop, para não
  pesar no vidro em celulares mais antigos. "Reduzir movimento" desliga tudo.

**Vidro, em regras:**
- Cartão: fundo do card a ~70% + `blur(24px)` + `saturate(170%)`, borda com brilho e uma
  linha de luz interna no topo.
- Transparência reduzida (`prefers-reduced-transparency`): fundo sólido, sem desfoque.
- Sem `backdrop-filter`: fundo sólido com a mesma borda.
- O texto nunca fica sobre a cor de um hábito. Ela fica na luz de fundo ou no ícone.

## 4. Decisões de dados (sem migration)

- Sequência por hábito (`computeStreak`) passa a devolver `since`: a data em que a sequência atual
  começou. Pendente hoje não quebra a sequência, como já era.
- Janela de leitura da home: 400 dias, igual à tela de Progresso. Sequências acima de 90 dias
  deixam de aparecer como "90+".
- Marcos: 3, 7, 14, 21, 30, 50, 100, 200 e 365 dias (`MILESTONES` em `lib/gamification`), os mesmos
  dos avisos de conquista. Em semanas (cota): 4, 8, 12, 26 e 52.
- Constância de um hábito: `scoreForDays` sobre os últimos 30 dias. Hábito de cota semanal conta em
  semanas, como hoje.
- Números de fundo da "Luz da rotina": só dados já lidos, sem nova consulta.

## 5. Escopo

**Entra:**
- Nova home de evolução (`/`), com hero, período, dias focados, check rápido, evolução semanal,
  mapa de 84 dias, metas e atalhos.
- Nova barra de navegação flutuante: Evolução, Hoje, (+), Semana, Perfil.
- Tokens e superfícies de vidro, fundo de luz, tipografia de destaque.
- Hoje, Semana, Progresso (análise), Perfil, login e cadastro reaproveitam os novos componentes.
- Testes para `since`, marcos, série diária, mapa e textos de insight.
- `docs/DESIGN.md`, `README.md` e checks atualizados para a nova escala visual.

**Fica de fora (e por quê):**
- Nova tabela ou coluna: exigiria migration no seu Supabase. Nada disso foi necessário.
- Refração SVG no vidro: sem suporte confiável no Safari do iPhone.
- Gráfico de várias linhas com cores de hábito: exigiria validar uma paleta categórica nova.
- Preview autenticado: o sandbox não tem Supabase. A verificação visual usa dados fictícios
  renderizados pelos mesmos componentes, ver seção 6.

## 6. Verificação

1. Testes unitários novos (`npm test`).
2. `npx tsc --noEmit`, `npm run lint`, `npm run check:contrast`, `npm run check:ui`,
   `npm run check:db`, `npm run build`.
3. Capturas em 390 px, nos temas claro e escuro, com dados fictícios realistas
   (sequências longas, pausa, hábito de quantidade, hábito semanal, dia em aberto).
   As capturas ficam fora do repositório.
4. Limitação declarada: a home real depende de login. Não foi testada contra os seus dados.

## 7. Decisões tomadas na implementação

- **Lógica fora da página.** `lib/progress/home.ts` monta o modelo da home (função pura, testada).
  `components/evolution/EvolutionDashboard.tsx` só desenha. A página real e a verificação visual com
  dados fictícios usam o mesmo código, então o que foi visto é o que vai para o ar.
- **Progresso sai da barra, mas continua.** A aba virou "Evolução" (a home). A análise completa
  (`/progress`), o calendário e a revisão ficam como atalhos no fim da home.
- **Períodos 7, 30 e 60 dias**, como já existiam no Progresso. Não criei o de 90 dias.
- **Janela de 400 dias** para sequências. Acima de 90 dias o número deixa de aparecer como "90+".
- **Sem migration e sem consulta nova**, exceto as tarefas do período, que o Progresso já lia.
- **Verificação visual**: a home e a aba Hoje foram renderizadas com dados fictícios em 390 px, nos
  dois temas, e foram conferidas: sem rolagem horizontal, sem erro no console, folha do "+" e login
  também. Os arquivos de preview não entram no commit.
- Dois problemas que apareceram na verificação e foram corrigidos: rolagem horizontal causada pela
  tabela de apoio do leitor de tela (`sr-only` direto em `<table>`), e `capitalize` do CSS que
  transformava "1 de dezembro" em "1 De Dezembro". Ambos estão em `docs/DESIGN.md`, em "Armadilhas".
