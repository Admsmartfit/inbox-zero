# Inbox Zero em português: instalação

**Você vai precisar de:**

- Um servidor Linux com `git`, `curl`, `openssl` e [Docker](https://docs.docker.com/engine/install/) (Compose 2.24 ou mais novo).
- 8 GB de memória (RAM + swap) e 20 GB livres em disco, porque o sistema é compilado no servidor.
- Um domínio com HTTPS, como `https://email.seudominio.com`.
- Uma chave de API da OpenAI, do Google Gemini ou da Anthropic. Assinaturas como ChatGPT Plus e Claude Pro não incluem a API.

## Passo 1: crie as chaves do seu e-mail

Troque `https://SEU-DOMINIO` pelo seu endereço.

**Gmail:** no [Google Cloud](https://console.cloud.google.com/apis/credentials), crie um projeto, ative a [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) e crie um **ID do cliente OAuth** do tipo **Aplicativo da Web** com estes URIs de redirecionamento:

- `https://SEU-DOMINIO/api/auth/callback/google`
- `https://SEU-DOMINIO/api/google/linking/callback`

Em [Acesso a dados](https://console.cloud.google.com/auth/scopes), adicione os escopos:

```
https://www.googleapis.com/auth/userinfo.profile
https://www.googleapis.com/auth/userinfo.email
https://www.googleapis.com/auth/gmail.modify
https://www.googleapis.com/auth/gmail.settings.basic
```

Se o app for **Externo**, adicione seu e-mail como usuário de teste em [Público-alvo](https://console.cloud.google.com/auth/audience).

**Outlook:** no [Portal do Azure](https://portal.azure.com), abra Microsoft Entra ID > **Registros de aplicativo** > **Novo registro** e adicione, na plataforma **Web**, estes URIs:

- `https://SEU-DOMINIO/api/auth/callback/microsoft`
- `https://SEU-DOMINIO/api/outlook/linking/callback`

Crie um segredo em **Certificados e segredos** e copie o **Valor**. Em **Permissões de API** > Microsoft Graph > Delegadas, adicione `openid`, `profile`, `email`, `User.Read`, `offline_access`, `Mail.ReadWrite`, `Mail.Send` e `MailboxSettings.ReadWrite`.

## Passo 2: execute o instalador

Na pasta do projeto:

```bash
bash instalar.sh
```

Responda às perguntas. O instalador gera as senhas, cria a configuração, inicia o sistema e mostra um resumo. A primeira execução pode demorar bastante.

Depois, aponte seu domínio para a porta 3000 do servidor. Com o [Caddy](https://caddyserver.com/docs/install), que cuida do HTTPS sozinho, basta isto em `/etc/caddy/Caddyfile`, seguido de `sudo systemctl reload caddy`:

```
email.seudominio.com {
    reverse_proxy 127.0.0.1:3000
}
```

Bloqueie a porta 3000 para acesso externo no firewall do provedor ou da rede. Regras do `ufw` não se aplicam a portas publicadas pelo Docker.

## Passo 3: conecte seu e-mail

Abra `https://SEU-DOMINIO/login`, clique em **Entrar com o Google** ou **Entrar com a Microsoft** e aprove as permissões. Se o Google avisar que o app não foi verificado, clique em **Avançado** e continue: é o esperado para um app próprio.

---

## Gmail em tempo real (recomendado)

Para as regras agirem assim que o e-mail chega, configure o Pub/Sub:

1. Crie um [tópico](https://console.cloud.google.com/cloudpubsub/topic/list).
2. Nas permissões do tópico, dê a `gmail-api-push@system.gserviceaccount.com` o papel **Publicador do Pub/Sub** (Pub/Sub Publisher).
3. Crie uma assinatura do tipo **Push** com o endereço que o instalador mostrou no resumo.
4. Execute `bash instalar.sh` de novo e informe o nome do tópico.

## Controlar o consumo de IA

- **Quem pode usar:** só os e-mails informados no instalador conseguem criar conta.
- **Modo econômico:** escolha "Econômico" no instalador para usar o modelo mais barato em todas as tarefas. Com o Gemini, ele já é usado automaticamente.
- **Limites por minuto e por dia:** o instalador pergunta quantas chamadas cada modelo pode fazer. Use números um pouco abaixo dos que aparecem em [aistudio.google.com](https://aistudio.google.com) > Limite de taxa. Quando um limite é atingido, o sistema passa para o próximo modelo da lista. Se todos atingirem o limite, a IA para até o limite ser liberado (o limite diário do Google reinicia à meia-noite do horário do Pacífico, por volta das 4h ou 5h em Brasília). Para mudar depois, edite `AI_MODEL_LIMITS` em `apps/web/.env` (formato `provedor:modelo=porMinuto/porDia`) e rode `docker compose up -d`.
- **IA gratuita de reserva:** o instalador oferece o Groq, que tem plano gratuito, como reserva automática.
- **Privacidade:** nos planos gratuitos, os provedores podem usar o conteúdo enviado para melhorar seus produtos. Para e-mail de empresa, prefira uma chave paga com limite.
- **Limite rígido (Gemini):** a chave criada em um projeto do Google Cloud sem faturamento fica no plano gratuito, com limites que o Google aplica sozinho. Com faturamento ativo, defina um teto em [Cotas](https://console.cloud.google.com/iam-admin/quotas) filtrando por "Generative Language API" (solicitações por dia) e crie um [alerta de orçamento](https://console.cloud.google.com/billing/budgets).
- **Menos processamento:** sem o Pub/Sub configurado, os e-mails não são processados em tempo real, o que reduz o consumo.

## Problemas comuns

| Problema | O que fazer |
|---|---|
| `redirect_uri_mismatch` ao entrar | O URI cadastrado precisa ser idêntico ao do resumo, com `https://` e sem barra no final. |
| A compilação para sem explicação | Geralmente falta memória. Adicione swap e execute o instalador de novo. |
| O endereço não abre | Veja `docker compose ps` e `docker compose logs -f web`. |
| Mudar domínio, chaves ou IA | Execute `bash instalar.sh` de novo. Seus dados são mantidos. |

**Backup:** guarde uma cópia segura de `apps/web/.env`. Sem ele, os dados salvos não podem ser lidos.

**Licença:** o projeto usa a AGPL-3.0 com termos adicionais. Empresas com 5 ou mais usuários precisam de uma licença comercial da Inbox Zero Inc., e é proibido vender o acesso ao sistema. Veja o arquivo [LICENSE](LICENSE).
