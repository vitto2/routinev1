# Avisos no iPhone (atalho do app Atalhos)

Os avisos saem do próprio iPhone. Um atalho do app **Atalhos** busca as tarefas pendentes no Routine e mostra como notificação, nos horários que você escolher. Não há servidor de push, chaves, cron nem permissão no navegador.

## O que chega

- Uma notificação com as pendências: atrasadas primeiro, depois as de hoje, pelo nome.
- Só chega quando há algo pendente. Na notificação do primeiro horário, também conta os hábitos ainda não feitos.
- Os horários você escolhe no iPhone. Sugestão: 9h, 12h, 15h, 18h e 21h.

Limites desta versão: o iOS pode atrasar alguns minutos. Os avisos "15 min antes" de tarefa com horário e os avisos por hábito não existem.

## 1. Configurar o servidor (uma vez)

Na Vercel (Settings > Environment Variables, ambiente **Production**), crie a variável `ATALHO_SEGREDO` com um texto aleatório de 32 caracteres ou mais. No seu computador:

```bash
openssl rand -hex 32
```

Depois faça **Redeploy** do último deploy de Production, sem build cache.

Pode apagar as variáveis que não são mais usadas: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `CRON_SECRET`.

No Supabase, nenhuma migration é necessária para os avisos. Se você tinha agendado o cron antigo, remova-o no SQL Editor:

```sql
select cron.unschedule('routine-reminders');
```

## 2. Copiar o link

No app, em **Perfil > Avisos pelo iPhone**, copie o link. Ele é pessoal: quem tiver o link vê suas pendências. Trate como senha.

## 3. Criar o atalho no iPhone

1. Abra o app **Atalhos** e toque em **+**. Dê o nome **Routine**.
2. Toque em **Adicionar Ação** e escolha **Obter Conteúdo de URL**. Cole o link copiado.
3. Adicione a ação **Se** e escolha a condição de que o texto **não está vazio** (em algumas versões aparece como "tem qualquer valor").
4. Dentro do **Se**, adicione **Mostrar Notificação**. Título: `Routine`. Corpo: a variável **Conteúdo de URL** (da ação 2).
5. Toque em ▶ para testar. Com pendências, a notificação aparece. Sem pendências, nada aparece.

Os nomes das ações podem variar um pouco conforme a versão do iOS.

## 4. Criar os horários

Repita estes passos para cada horário (9h, 12h, 15h, 18h e 21h):

1. Aba **Automação** > **+** > **Hora do Dia**.
2. Defina o horário, em **Repetir** escolha **Diariamente** e toque em **Próximo**.
3. **Adicionar Ação** > **Executar Atalho** > **Routine**, e toque em **Próximo**.
4. Desligue **Perguntar Antes de Executar** (ou escolha **Executar Imediatamente**) e toque em **OK**.

Permita as notificações em **Ajustes > Notificações > Atalhos**. Se houver um **Foco** ativo, ele pode silenciar os avisos.

## Problemas comuns

| O que aparece | Causa | O que fazer |
|---|---|---|
| "Link inválido." | link copiado errado, ou `ATALHO_SEGREDO` foi trocada | copie o link de novo no Perfil e atualize o atalho |
| "Atalho indisponível no servidor." | `ATALHO_SEGREDO` ausente ou com menos de 32 caracteres | crie a variável (passo 1) e faça o redeploy |
| "Erro ao montar as pendências." | erro no servidor | logs da Vercel, procure `[pendentes]` |
| Nada chega no horário | não há pendências, automação desligada, Foco ativo, ou atraso do iOS | toque em ▶ no atalho para testar |

## Trocar o link

Troque `ATALHO_SEGREDO` na Vercel e faça o redeploy. Todos os links antigos param de funcionar; copie o novo link para o atalho. O link não depende da sessão: continua valendo mesmo depois de sair da conta.

## Instalar no celular e no computador

- **iPhone (Safari):** Compartilhar > Adicionar à Tela de Início. Abra o Routine pelo ícone da Tela de Início. Precisa de iOS 16.4 ou mais recente.
- **Chrome (computador):** ícone de instalar na barra de endereço, ou Perfil > Instalar app.
- **Chrome (Android):** Perfil > Instalar app, ou menu > Adicionar à tela inicial.

A instalação exige HTTPS (a Vercel já fornece) e funciona a partir do deploy, não do `npm run dev`.
