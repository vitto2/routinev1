# Plano: importar automaticamente as contas do Nubank

Status: planejamento. Nada foi implementado. Fatos checados em 3/12/2026; o que ainda falta confirmar está em "Fatos" e em "Perguntas para a Pluggy".

## Resposta curta

Dá para trazer as transações sem digitar, mas não por uma API direta da Nubank para contas pessoais (não encontrei nenhuma). O caminho regulado é o Open Finance: você autoriza no próprio app do Nubank, e um agregador entrega as transações ao Routine. A Pluggy é a mais citada; a Belvo é alternativa.

A Pluggy tem um conector gratuito para uso pessoal, limitado a 5 conexões ativas. Isso pode tornar a opção A sem custo, mas ainda não sabemos se ele vale para um app próprio e se inclui o Open Finance e o cartão do Nubank.

O trabalho difícil não é a conexão, e sim evitar duplicatas (fatura do cartão, contas já pagas, lançamentos manuais, transferências entre contas suas). Por isso o plano começa pela conciliação, que serve às duas opções.

## Opções

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Open Finance via agregador** (Pluggy ou Belvo) | Você autoriza no app do Nubank; o agregador envia contas e transações; sincronização diária | Automático; você não entrega sua senha ao app; pode ser gratuito para uso pessoal (Pluggy) | Conector gratuito limitado a 5 conexões, com alcance a confirmar; conectores de Open Finance são "Premium" na Pluggy; consentimento expira; cartão a confirmar |
| **B. Importar extrato** (OFX ou CSV exportado do app) | Você exporta e envia o arquivo; o app mostra prévia e você revisa | Grátis; sem terceiros; sem senha | Manual, a cada período; formato a confirmar; PDF é bem mais difícil de ler |
| **C. Ler e-mails ou notificações** | Parser de mensagens | Sem custo | Frágil, muda sem aviso, cobertura parcial. Não recomendado |
| **D. Login com CPF e senha** (raspagem) | O app entra na conta com a sua senha | Funciona com qualquer banco | Guarda senha bancária; contraria os termos do banco; quebra com frequência; risco alto de segurança e LGPD. Não recomendado |

## Recomendação

1. **Fase 1: conciliação e importação de extrato (opção B).** É necessária em qualquer cenário, não custa nada e não depende de terceiros.
2. **Fase 2: conector Open Finance (opção A).** Só avance se a Pluggy confirmar as três condições abaixo:
   - seu app pode usar o conector gratuito para os próprios dados;
   - o Open Finance do Nubank está liberado sem plano pago;
   - o cartão Nubank (faturas e transações) vem pelo Open Finance.
3. **Teste antes de decidir, se você quiser.** O trial da Pluggy dá 15 dias de acesso completo à API. Com a sua conta Nubank real, dá para ver se cartão e transações chegam. Depois do trial, sem plano ativo, as conexões de contas reais ficam pausadas. Por isso, confirme o plano gratuito antes de depender dele.

## Perguntas para a Pluggy

Enviar ao suporte ou ao comercial antes de contratar ou de montar a integração:

1. Meu app próprio pode usar o conector MeuPluggy gratuito para acessar os meus dados, ou ele vale só para o app MeuPluggy?
2. O Open Finance da Nubank está liberado no plano gratuito, ou precisa de habilitação comercial?
3. O Open Finance da Nubank retorna faturas e transações do cartão, com as parcelas?
4. Qual a validade do consentimento, e a renovação é automática?
5. Quais são os limites de chamadas no plano gratuito?

## Fluxo alvo

- **Conectar:** botão "Conectar banco" → widget do agregador → escolher Nubank → autorizar no app do Nubank → o app guarda só o identificador do vínculo.
- **Sincronizar:** automático uma vez por dia, e botão "Atualizar". Busca só o que é novo desde a última sincronização.
- **Importar extrato:** enviar o arquivo → prévia → mesma fila de revisão.
- **Revisar:** seção "Transações a revisar" dentro do Financeiro. Cada item mostra data, descrição, valor, categoria sugerida e status (nova, possível duplicata, ignorada, lançada). Ações: confirmar, trocar categoria, vincular a um lançamento existente, ignorar.
- **Regras:** ao ignorar ou categorizar uma descrição, o app guarda uma regra para as próximas vezes (ex.: "Transferência para ..." → ignorar).

## Regras de conciliação (em ordem)

1. **Identificador externo já importado:** não duplica. Chave única por usuário e provedor.
2. **Pagamento da fatura do cartão, na conta corrente:** não vira despesa, porque as compras do cartão já contam. Se o cartão não estiver conectado, o total da fatura vira uma despesa marcada para revisão.
3. **Pagamento de conta cadastrada (Contas):** se valor e data (±3 dias) batem com um pagamento que o app já registrou, vincula em vez de criar outro.
4. **Lançamento manual parecido** (mesmo valor, data ±3 dias, descrição semelhante): marca como "possível duplicata" e você decide.
5. **Transferência entre contas suas** (Pix para si mesmo, caixinhas): ignorada por padrão; a regra é aprendida na primeira vez.
6. **Compra parcelada no cartão:** não criar nada automaticamente. Oferecer o vínculo com um parcelamento já cadastrado, ou lançar só a parcela do mês. Definir com exemplos reais na fase 1.
7. **Estorno:** revisão manual na fase 1, sem regra automática.

## Modelo de dados (rascunho, sem migração)

- **`bank_connections`**: id, user_id, provedor (`pluggy` ou `statement`), instituição, external_item_id (nulo na importação de arquivo), status (`active`, `expired`, `error`), consent_expires_on, last_synced_at, created_at. RLS: só o dono.
- **`bank_transactions`**: id, user_id, connection_id, external_id, kind (`income` ou `expense`, como em `finance_entries`), amount_cents (positivo), account_kind (`checking` ou `credit`), occurred_on, description, provider_category, status (`new`, `linked`, `imported`, `ignored`), entry_id (nulo; `on delete set null`, então apagar o lançamento devolve a transação para revisão), created_at. Única por (user_id, provedor, external_id). RLS: só o dono, com `exists` para `connection_id` e `entry_id`, igual à correção de `finance_bill_payments`.
- **`bank_rules`**: user_id, match (texto contido na descrição), action (`ignore` ou `category:<chave>`), created_at.

## Segurança e privacidade

- Chaves do agregador só em variáveis de ambiente do servidor. Nunca no navegador nem no repositório.
- Não armazenamos a senha bancária. Guardamos só o identificador do vínculo. Tokens do agregador ficam no servidor.
- RLS em todas as tabelas novas, com testes entre usuários no `check:db`, como já fizemos com as contas.
- Desconectar apaga o vínculo e as transações importadas. Excluir a conta apaga tudo (cascata).
- LGPD: dado financeiro é sensível. Se o app for só seu, o risco fica com você. Se outras pessoas usarem, é preciso política de privacidade, consentimento explícito e contrato com o agregador como operador.
- Se houver webhooks, validar a assinatura antes de processar.

## Riscos

- O consentimento expira e a sincronização para até a renovação. O app precisa avisar ("Reconecte o Nubank") e mostrar "Atualizado há X dias".
- Os dados do Open Finance podem chegar com atraso em relação ao app do banco.
- O plano gratuito pode mudar de regra, ou passar a exigir plano pago.
- Mudanças de API ou de termos do agregador.
- A conciliação é heurística. Erros precisam ser desfeitos (status "ignorada" e desvincular resolvem).
- Custo recorrente, se o plano for pago.

## Fatos

Fontes lidas em 3/12/2026. As citações foram traduzidas pelo agente de leitura, porque as páginas estão em português e inglês. Confira o original antes de contratar.

Confirmado nas páginas:
- Pluggy, [página de preços](https://pluggy.ai/precos): o conector MeuPluggy gratuito tem o "limite de 5 conexões ativas por titular". Depois do trial, o uso pessoal da API com os próprios dados é gratuito "via conector MeuPluggy".
- Pluggy, mesma página: plano Dados a partir de R$ 2.500/mês, até 500 conexões ativas, com contas, transações, cartões e webhooks de atualização. Trial de 15 dias de acesso completo à API. Depois do trial, conexões de contas reais ficam pausadas até ativar um plano, e os dados são guardados por 30 dias.
- Pluggy, [README do MeuPluggy](https://github.com/pluggyai/meu-pluggy): o app é descrito como gratuito para o consumidor, e a atualização das informações é diária.
- Pluggy, [visão geral do Open Finance](https://docs.pluggy.ai/en/docs/open-finance/overview): o Nubank aparece para contas pessoais e empresariais. Conectores de Open Finance são um recurso "Premium" que o comercial precisa habilitar.
- Pluggy, [criação de item](https://docs.pluggy.ai/en/docs/open-finance/creating-item): o login do banco abre em pop-up na página da instituição, e o passo depende da instituição (QR code, link para o app ou credenciais). Não encontrei o passo específico do Nubank.
- [Página do Nubank sobre Open Finance](https://nubank.com.br/nu/open-finance-nubank): o compartilhamento é opcional e fica no app do Nubank. A página não cita a Pluggy.
- A Pluggy separa os limites da própria API dos limites que os bancos impõem: [documentação de limites](https://docs.pluggy.ai/docs/rate-limits-of) (documentação anterior).

Não confirmado:
- Se o conector gratuito serve para um app próprio, e não só para o app MeuPluggy.
- Se o Open Finance do Nubank está liberado no plano gratuito. O rótulo "Premium" pesa aqui.
- Se o cartão Nubank (faturas e transações) vem pelo Open Finance. Não encontrei menção específica.
- Validade do consentimento. O prazo de 12 meses é de memória; conferir a Resolução Conjunta nº 1 no [site do BCB](https://normativos.bcb.gov.br).
- Limites de chamadas, e preço por conexão ou por usuário final: não encontrados.
- Belvo: preço não verificado. Um [relato no TabNews](https://www.tabnews.com.br/GuilhermeVieira/estou-desenvolvendo-um-app-de-financas-pessoais-e-nao-consigo-pagar-o-open-finance-pluggy-r2-5k-mes-belvo-r6k-mes-tecnospeed-r1-5k-de-entrada-r540) cita R$ 6 mil por mês, sem fonte oficial.
- Um [site de terceiros (Toolmage)](https://www.toolmage.com/pt/tool/pluggy/) cita trial de 14 dias e 20 contas. Isso contradiz a página oficial (15 dias), então vale a página oficial.

## Decisões em aberto

1. O app é só para você, ou outras pessoas vão usar? Isso decide se o conector gratuito pode servir o app.
2. Você quer testar a Pluggy no trial de 15 dias com a sua conta Nubank? A autorização é feita por você no app do Nubank; eu não recebo sua senha.
3. Começamos pela fase 1 (importação de extrato e revisão)? Ela serve a qualquer cenário.
4. Você consegue exportar um extrato do app do Nubank? Um arquivo de exemplo, com os dados pessoais apagados, mostra o formato real.

## Fora de escopo nesta fase

Investimentos, outros bancos, saldo em tempo real e previsão de caixa a partir do extrato.
