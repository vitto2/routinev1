# Plano: importar automaticamente as contas do Nubank

Status: implementado na v1 (ver "Como ficou na v1" no fim). Fatos lidos em 3/12/2026 na documentação pública da Pluggy; o que falta confirmar está em "Fatos" e em "Perguntas para a Pluggy".

## Resposta curta

Pelo que a documentação da Pluggy diz, o caminho pessoal e gratuito parece servir para o Nubank:

- o Nubank aparece entre as instituições suportadas ("50+ instituições incluindo Nubank");
- a autorização bancária acontece no próprio Meu Pluggy, uma única vez, então você não entrega sua senha ao app do Routine;
- o plano gratuito permite até 5 conexões, só dos seus próprios dados, e a página fala em construir uma ferramenta pessoal, inclusive self-hosted.

Dois pontos ainda travam a implementação:

1. **Identificador da conexão:** a documentação manda guardar o id do item quando a conexão é criada, e diz que a listagem de itens não está disponível para contas do Meu Pluggy. Não está claro como o Routine recebe esse id.
2. **Validade do consentimento:** a página de consentimentos diz que, por padrão, não há expiração, mas a introdução da mesma página diz o contrário. Quando for preciso renovar, o usuário passa de novo pelo fluxo de consentimento.

No cartão, segundo a leitura da página de transações, as transações da fatura aberta voltam com status PENDING. A fatura como objeto só aparece depois de fechada ou vencida (depende da instituição). Parcelas não têm suporte declarado.

Por isso o plano começa pela conciliação (fase 1). Ela serve a qualquer cenário, inclusive se o caminho gratuito não funcionar.

## Opções

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Open Finance pelo caminho pessoal (Meu Pluggy)** | Você autoriza no Meu Pluggy, uma vez; o Routine lê os dados pela API, com o id da conexão guardado | Automático para conta e cartão; sem senha no Routine; gratuito para uso pessoal (até 5 conexões) | Obtenção do id da conexão não está clara; validade do consentimento contraditória; parcelas sem suporte declarado; só para uso pessoal |
| **A2. Open Finance por agregador pago** (Pluggy Dados, ou Belvo) | Conexão direta no banco, sem passar pelo Meu Pluggy, dentro do Routine | Serve outras pessoas; conexão embutida no app | A partir de R$ 2.500/mês na Pluggy (página oficial); Belvo: preço não verificado; conectores de Open Finance precisam de habilitação comercial |
| **B. Importar extrato** (OFX ou CSV exportado do app) | Você exporta e envia o arquivo; o app mostra prévia e você revisa | Grátis; sem terceiros; sem senha | Manual, a cada período; formato a confirmar; PDF é bem mais difícil de ler |
| **C. Ler e-mails ou notificações** | Parser de mensagens | Sem custo | Frágil, muda sem aviso, cobertura parcial. Não recomendado |
| **D. Login com CPF e senha** (raspagem) | O app entra na conta com a sua senha | Funciona com qualquer banco | Guarda senha bancária; contraria os termos do banco; quebra com frequência; risco alto de segurança e LGPD. Não recomendado |

## Recomendação

1. **Fase 1: conciliação e importação de extrato (opção B).** É necessária em qualquer cenário: evita duplicatas, cobre o caso em que o caminho gratuito não funcionar e recebe os dados de qualquer fonte. Não custa nada.
2. **Fase 2: conexão automática pelo caminho pessoal (opção A).** Só começar se a Pluggy confirmar:
   - como o app obtém o identificador da conexão criada no Meu Pluggy (esse é o bloqueio técnico);
   - que o acesso do app próprio aos dados dessa conexão é liberado no plano gratuito;
   - a validade do consentimento.
3. **Se a Pluggy disser que não é possível no gratuito:** a alternativa é o plano pago (a partir de R$ 2.500/mês) ou o extrato (opção B), que segue sem custo.
4. **Teste de baixo custo, se você quiser:** instale o Meu Pluggy, conecte o Nubank e veja o que chega: contas, transações da conta, transações pendentes do cartão e faturas fechadas. Veja também se o id da conexão aparece em algum lugar.

## Perguntas para a Pluggy

Enviar ao suporte ou ao comercial:

1. Como um app próprio, de uso pessoal, obtém o identificador (item id) de uma conexão criada no Meu Pluggy? A listagem de itens não está disponível para contas do Meu Pluggy.
2. O acesso aos dados dessas conexões, via API, é liberado no plano gratuito, até 5 conexões?
3. Qual a validade do consentimento Open Finance do Nubank? A página de consentimentos diz que não há expiração por padrão, mas a introdução diz o contrário.
4. As transações da fatura aberta do Nubank aparecem como PENDING? Mudam quando a fatura fecha? Há dados de parcelas?
5. Quais limites de chamadas existem no plano gratuito?

## Fluxo alvo

- **Conectar (caminho pessoal):** você autoriza o Nubank no Meu Pluggy, uma vez. O Routine guarda o identificador da conexão (como obtê-lo: a confirmar).
- **Sincronizar:** automático uma vez por dia, e botão "Atualizar". Busca só o que é novo desde a última sincronização.
- **Importar extrato:** enviar o arquivo → prévia → mesma fila de revisão.
- **Revisar:** seção "Transações a revisar" dentro do Financeiro. Cada item mostra data, descrição, valor, categoria sugerida e status (nova, possível duplicata, ignorada, lançada). Transações pendentes aparecem marcadas. Ações: confirmar, trocar categoria, vincular a um lançamento existente, ignorar.
- **Regras:** ao ignorar ou categorizar uma descrição, o app guarda uma regra para as próximas vezes (ex.: "Transferência para ..." → ignorar).

## Regras de conciliação (em ordem)

1. **Identificador externo já importado:** não duplica. Chave única por usuário e provedor. Transações pendentes podem trocar de identificador quando são lançadas; nesse caso, a regra 4 evita a duplicata.
2. **Pagamento da fatura do cartão, na conta corrente:** não vira despesa, porque as compras do cartão contam. Se as compras ainda não chegaram, o pagamento fica marcado para revisão. Se o cartão não estiver conectado, o total da fatura vira uma despesa marcada para revisão.
3. **Pagamento de conta cadastrada (Contas):** se valor e data (±3 dias) batem com um pagamento que o app já registrou, vincula em vez de criar outro.
4. **Lançamento manual parecido** (mesmo valor, data ±3 dias, descrição semelhante): marca como "possível duplicata" e você decide.
5. **Transferência entre contas suas** (Pix para si mesmo, caixinhas): ignorada por padrão; a regra é aprendida na primeira vez.
6. **Compra parcelada no cartão:** não criar nada automaticamente. Oferecer o vínculo com um parcelamento já cadastrado, ou lançar só a parcela do mês. Definir com exemplos reais na fase 1.
7. **Estorno:** revisão manual na fase 1, sem regra automática.

## Modelo de dados (rascunho, sem migração)

- **`bank_connections`**: id, user_id, provedor (`pluggy` ou `statement`), instituição, external_item_id (nulo na importação de arquivo; guardado na criação da conexão), status (`active`, `expired`, `error`), consent_expires_on (nulo quando não há expiração), last_synced_at, created_at. RLS: só o dono.
- **`bank_transactions`**: id, user_id, connection_id, external_id, kind (`income` ou `expense`, como em `finance_entries`), amount_cents (positivo), account_kind (`checking` ou `credit`), is_pending (boolean), occurred_on, description, provider_category, status (`new`, `linked`, `imported`, `ignored`), entry_id (nulo; `on delete set null`, então apagar o lançamento devolve a transação para revisão), created_at. Única por (user_id, provedor, external_id). RLS: só o dono, com `exists` para `connection_id` e `entry_id`, igual à correção de `finance_bill_payments`.
- **`bank_rules`**: user_id, match (texto contido na descrição), action (`ignore` ou `category:<chave>`), created_at.

## Segurança e privacidade

- Chaves do agregador só em variáveis de ambiente do servidor. Nunca no navegador nem no repositório.
- Não armazenamos a senha bancária. No caminho pessoal, a autorização acontece no Meu Pluggy. Guardamos só o identificador da conexão.
- RLS em todas as tabelas novas, com testes entre usuários no `check:db`, como já fizemos com as contas.
- Desconectar apaga o vínculo, as transações pendentes e as ignoradas. As já lançadas ou vinculadas ficam guardadas, sem conexão, para não duplicar se a conta for conectada de novo (migração 0009). Excluir o usuário apaga tudo (cascata).
- LGPD: dado financeiro é sensível. Se o app for só seu, o risco fica com você. Se outras pessoas usarem, o plano gratuito não vale: é preciso plano pago e contrato com o agregador como operador, além de política de privacidade e consentimento explícito.
- Se houver webhooks, validar a assinatura antes de processar.

## Riscos

- **Identificador da conexão:** sem ele, o app não lê a conexão. É o maior risco técnico e depende da resposta da Pluggy.
- **Consentimento:** validade contraditória na documentação. Se houver expiração, a renovação é feita pelo usuário. O app precisa avisar ("Reconecte o Nubank") e mostrar "Atualizado há X dias".
- **Cartão:** transações pendentes podem trocar de identificador ou de valor quando são lançadas. A conciliação precisa tratar isso.
- **Parcelas:** sem suporte declarado. Continuam manuais ou revisadas.
- **Plano gratuito:** vale só para uso pessoal, com até 5 conexões. Se o app atender outras pessoas, é preciso plano pago. A Pluggy pode mudar essas regras.
- **Atraso:** os dados podem chegar com atraso em relação ao app do banco.
- **Conciliação heurística:** erros precisam ser desfeitos (status "ignorada" e desvincular resolvem).
- **Custo recorrente**, se o plano for pago.

## Fatos

Fontes: documentação pública da Pluggy e páginas relacionadas, lidas em 3/12/2026 por um agente de leitura. As citações estão em inglês quando a página está em inglês. Confira os originais antes de decidir.

Confirmado nas páginas:
- Caminho pessoal, [Meu Pluggy](https://pluggy.ai/meu-pluggy): "No plano gratuito você mantém até 5 conexões ativas, todas de contas do mesmo titular". A página fala em "construir uma ferramenta pessoal", e a API funciona "de onde quiser", inclusive em "app self-hosted". Ela também diz que o Meu Pluggy "não atende esse caso" quando o app atende outras pessoas. Conectar direto no banco, sem passar pelo Meu Pluggy, exige plano pago.
- Guia da API, [guia do Meu Pluggy](https://meu.pluggy.ai/api-guide): "a autorização bancária acontece aqui no Meu Pluggy, uma única vez". "Suporta 50+ instituições incluindo Nubank". "Cada conexão cria um Item". "Guarde o id de cada item quando a conexão é criada". "Um id por banco é tudo o que este caminho precisa". A listagem "não está disponível para contas Meu Pluggy".
- Preços, [página de preços](https://pluggy.ai/precos): plano Dados a partir de R$ 2.500/mês, até 500 conexões ativas, com contas, transações, cartões e webhooks de atualização. Trial de 15 dias de acesso completo à API. Sem plano, após o trial, as conexões de contas reais ficam pausadas, e os dados são guardados por 30 dias. A mesma página diz que o uso pessoal da API com os próprios dados é gratuito "via conector MeuPluggy" depois do trial.
- Consentimento, [consentimentos](https://docs.pluggy.ai/en/docs/connections/consents): "By default, Open Finance Consents have no expiration." Há exceções por instituição (um banco PJ tem um ano por padrão). A introdução da mesma página diz que o consentimento "is created with an expiration date", o que contradiz. Renovação: "The user will go through the consent flow once again, renewing the consent." Não é automática.
- Transações da fatura aberta, [transações](https://docs.pluggy.ai/en/docs/products/transactions): segundo a leitura do agente, a página diz que "the status will return them as PENDING". Conferir no original. Parcelas: os conectores de Open Finance "do not return this field" para o valor total (totalAmount). Não há suporte declarado para número e total de parcelas.
- Fatura como objeto, [perguntas frequentes](https://docs.pluggy.ai/en/docs/open-finance/considerations-faq): "open bills are not returned until the bills are closed or overdue", dependendo da instituição.
- Open Finance, [visão geral](https://docs.pluggy.ai/en/docs/open-finance/overview): "If you are interested in using Open Finance Connectors, please contact our sales team to enable it for your plan."
- Renovação de consentimento, [perguntas frequentes](https://docs.pluggy.ai/en/docs/open-finance/considerations-faq): "Customers will be required to ask for a new consent of their user on the existing item to renew the consent".
- Listagem de itens, [conexões](https://docs.pluggy.ai/en/docs/connections/item): "Item listing cannot be enabled on the Free plan or on Meu Pluggy personal-use accounts". Alcance a confirmar.
- Atualização diária: [README do Meu Pluggy](https://github.com/pluggyai/meu-pluggy).
- Fluxo de autorização, [criação de item](https://docs.pluggy.ai/en/docs/open-finance/creating-item): depende da instituição (QR code, link para o app ou credenciais). Passo específico do Nubank: não encontrado.
- [Página do Nubank sobre Open Finance](https://nubank.com.br/nu/open-finance-nubank): o compartilhamento é opcional e fica no app do Nubank. A página não cita a Pluggy.
- A Pluggy separa os limites da própria API dos limites que os bancos impõem: [documentação de limites](https://docs.pluggy.ai/docs/rate-limits-of) (documentação anterior).

Não confirmado:
- Como o app obtém o id do item no caminho pessoal. Este é o bloqueio técnico.
- Se o acesso via API às conexões do Meu Pluggy é liberado para um app próprio no plano gratuito.
- Se o alerta "Premium" dos conectores de Open Finance se aplica ao caminho do Meu Pluggy, ou só à conexão direta.
- Validade do consentimento, por causa da contradição na documentação. O prazo de 12 meses é de memória; conferir a Resolução Conjunta nº 1 no [site do BCB](https://normativos.bcb.gov.br).
- Se as transações pendentes trocam de identificador quando são lançadas. É uma hipótese a testar.
- Parcelas do cartão Nubank: sem suporte declarado.
- Limites de chamadas, e preço por conexão ou por usuário final: não encontrados.
- Belvo: preço não verificado. Um [relato no TabNews](https://www.tabnews.com.br/GuilhermeVieira/estou-desenvolvendo-um-app-de-financas-pessoais-e-nao-consigo-pagar-o-open-finance-pluggy-r2-5k-mes-belvo-r6k-mes-tecnospeed-r1-5k-de-entrada-r540) cita R$ 6 mil por mês, sem fonte oficial.
- Um [site de terceiros (Toolmage)](https://www.toolmage.com/pt/tool/pluggy/) cita trial de 14 dias e 20 contas. Isso contradiz a página oficial (15 dias), então vale a página oficial.

## Decisões em aberto

1. O Routine é só para você? Se sim, o caminho gratuito pode servir. Se outras pessoas usarem, o plano pago (a partir de R$ 2.500/mês) é obrigatório.
2. Você quer testar o Meu Pluggy com a sua conta Nubank? A autorização é feita por você, no Meu Pluggy; eu não recebo sua senha. O teste responde o que a documentação não responde: o id da conexão e as transações pendentes do cartão.
3. Quem envia as perguntas à Pluggy? Você envia pelo seu cadastro, ou eu deixo um texto pronto.
4. Começamos pela fase 1 (importação de extrato e revisão)? Ela serve a qualquer cenário. Se puder, exporte um extrato do app do Nubank como exemplo, com os dados pessoais apagados, para ver o formato real.

## Fora de escopo nesta fase

Investimentos, outros bancos, saldo em tempo real e previsão de caixa a partir do extrato.

## Como ficou na v1 (implementado)

Mudanças em relação ao plano acima, decididas na implementação:

- **Só transações liquidadas (POSTED) entram.** As pendentes ficam de fora até liquidarem. A documentação ainda não confirma se o identificador muda nesse momento, então não arriscamos duplicar.
- **Nada vira lançamento sem confirmação.** Em Financeiro > Revisar: Lançar (com a sugestão), Ajustar (categoria e forma de pagamento), Vincular a um lançamento que já existe, Ignorar, ou Sempre ignorar (regra pela descrição).
- **Categoria sugerida pelo app**, por palavras-chave. A categoria do Pluggy exige o plano Pro, então não é usada.
- **Uma conexão por usuário.** Em Financeiro > Banco, Conectar pelo Pluggy abre o widget do Pluggy (pacote `react-pluggy-connect`), que devolve o ID da conexão sem colar nada. O token do widget é criado no servidor, com o ID do usuário, e o `connectBank` só grava o item se ele for desse usuário ou não tiver ID de usuário (item criado no painel do Meu Pluggy). Colar o ID continua como plano B, recolhido na mesma tela, para quando o widget não abrir.
- **Sincronização manual**, e automática ao abrir a revisão quando a última passou de 12 h. Sem cron e sem chave de service role.
- **Sinal dos valores** (confirmar na primeira sincronização real): em cartão, positivo é compra e negativo é pagamento ou estorno (ignorado). Em conta, negativo é saída.
- **Pagamento de fatura** saindo da conta corrente fica ignorado, porque as compras do cartão já entram.
- **Caixinhas e poupança** (contas BANK) também entram. Transferências para elas aparecem como saídas; use "Sempre ignorar" para a descrição.
- **Parcelas:** quando o banco informa a parcela, ela aparece na observação do lançamento. O app não cria as parcelas futuras.
- **Desconectar** apaga as pendentes e as ignoradas. As já lançadas ou vinculadas ficam guardadas sem conexão, então não voltam à revisão ao reconectar (migração 0009).
- **Migrações:** `supabase/migrations/0008_banco.sql` e `supabase/migrations/0009_banco_desconexao.sql`. Variáveis: `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`, só na Vercel.
