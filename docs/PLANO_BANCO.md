# Plano: importar automaticamente as contas do Nubank

Status: planejamento. Nada foi implementado. As decisões em aberto estão no fim.

## Resposta curta

Dá para trazer as transações sem digitar, mas não por uma API direta da Nubank para contas pessoais (não encontrei nenhuma). O caminho regulado é o Open Finance: você autoriza no próprio app do Nubank, e um agregador (a Pluggy é a mais citada; a Belvo é alternativa) entrega as transações ao Routine.

O trabalho difícil não é a conexão, e sim evitar duplicatas (fatura do cartão, contas já pagas, lançamentos manuais, transferências entre contas suas). Por isso o plano começa pela conciliação, alimentada primeiro por arquivo de extrato, sem custo, e só depois pelo conector.

## Opções

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. Open Finance via agregador** (Pluggy ou Belvo) | Você autoriza no app do Nubank; o agregador envia contas e transações; sincronização automática | Automático; você não entrega sua senha ao app | Custo e limites do agregador; consentimento expira e precisa de renovação; dependência de terceiro; cobertura de cartão a confirmar |
| **B. Importar extrato** (OFX ou CSV exportado do app) | Você exporta e envia o arquivo; o app mostra prévia e você revisa | Grátis; sem terceiros; sem senha | Manual, a cada período; formato a confirmar; PDF é bem mais difícil de ler |
| **C. Ler e-mails ou notificações** | Parser de mensagens | Sem custo | Frágil, muda sem aviso, cobertura parcial. Não recomendado |
| **D. Login com CPF e senha** (raspagem) | O app entra na conta com a sua senha | Funciona com qualquer banco | Guarda senha bancária; contraria os termos do banco; quebra com frequência; risco alto de segurança e LGPD. Não recomendado |

## Recomendação

1. **Fase 1: conciliação e importação de extrato (opção B).** Sem custo e sem terceiros. Essa parte é reaproveitada pela opção A.
2. **Fase 2: conector Open Finance (opção A).** Troca o upload pela sincronização diária. Só vale a pena se o uso pessoal for gratuito ou se o preço couber no orçamento. Os preços ainda estão sendo confirmados (ver "Fatos").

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
- Mudanças de API ou de termos do agregador.
- A conciliação é heurística. Erros precisam ser desfeitos (status "ignorada" e desvincular resolvem).
- Custo recorrente, se o plano for pago.

## Fatos

Confirmados nas fontes:
- O Open Finance é opcional e o cliente controla quais dados compartilha: [página da Nubank sobre Open Finance](https://nubank.com.br/nu/open-finance-nubank).
- A Pluggy separa os limites da própria API dos limites que os bancos impõem: [documentação da Pluggy](https://docs.pluggy.ai/docs/rate-limits-of).
- Uma página de terceiros cita trial de 14 dias com até 20 contas conectadas. Não é fonte oficial: [Toolmage](https://www.toolmage.com/pt/tool/pluggy/).

Ainda não confirmados:
- Se o Meu Pluggy é gratuito, e com que limite, para uso pessoal. (Verificação em andamento.)
- Preços dos planos pagos. Um relato no TabNews diz que o custo era cerca de R$ 2,5 mil por mês na Pluggy e R$ 6 mil na Belvo: [relato](https://www.tabnews.com.br/GuilhermeVieira/estou-desenvolvendo-um-app-de-financas-pessoais-e-nao-consigo-pagar-o-open-finance-pluggy-r2-5k-mes-belvo-r6k-mes-tecnospeed-r1-5k-de-entrada-r540). Não é fonte oficial.
- Se a Nubank entrega fatura e transações do cartão pelo Open Finance.
- Validade do consentimento. O prazo de 12 meses é de memória; conferir a Resolução Conjunta nº 1 no [site do BCB](https://normativos.bcb.gov.br).
- Formato exato do extrato da Nubank (OFX ou CSV) e se a fatura do cartão pode ser exportada.

## Decisões em aberto

1. O app é só para você, ou outras pessoas vão usar?
2. Se o uso pessoal não for gratuito, você aceita pagar um agregador? Qual teto mensal?
3. Começamos pela importação de extrato e ligamos o conector depois, ou esperamos pelo conector?
4. Você consegue exportar um extrato do app do Nubank? Um arquivo de exemplo, com os dados pessoais apagados, mostra o formato real.

## Fora de escopo nesta fase

Investimentos, outros bancos, saldo em tempo real e previsão de caixa a partir do extrato.
