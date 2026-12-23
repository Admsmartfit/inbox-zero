# Inbox Zero em português: manual de instalação

Este manual leva você do zero até o sistema funcionando, em 8 etapas. Reserve de 1 a 2 horas; a maior parte é a compilação, que roda sozinha.

Ao longo do texto, troque **`SEU-DOMINIO`** pelo endereço que você vai usar, por exemplo `email.suaempresa.com.br`.

## Antes de começar

Você vai precisar de:

| Item | Detalhe |
|---|---|
| Servidor Linux | Ubuntu, Debian ou Mint, com acesso ao terminal e `sudo` |
| Memória | 8 GB somando RAM e swap (a etapa 1 mostra como conferir) |
| Disco | 20 GB livres |
| Domínio | Um subdomínio seu, com HTTPS (a etapa 2 resolve o HTTPS) |
| Conta Google | Uma conta Gmail pessoal para criar as chaves. Contas de empresa (Workspace) costumam ter o Google Cloud bloqueado pelo administrador |
| Chave de IA | Google Gemini (tem plano gratuito), OpenAI ou Anthropic. Assinaturas como ChatGPT Plus e Claude Pro **não** servem |

Tenha à mão um bloco de notas seguro, como um gerenciador de senhas, para guardar as chaves que você vai criar. Várias delas só aparecem **uma vez**.

---

## Etapa 1: prepare o servidor

Conecte-se ao servidor e confira se ele tem o necessário:

```bash
free -h            # memória: some as colunas "total" de Mem e Swap
df -h ~            # disco: veja a coluna "Disp."
docker --version
docker compose version
git --version
```

**Se faltar o Docker:** siga o guia oficial em <https://docs.docker.com/engine/install/>. Depois, rode `sudo usermod -aG docker $USER`, saia e entre de novo no servidor.

**Se faltar git, curl ou openssl:**

```bash
sudo apt update && sudo apt install -y git curl openssl
```

**Se a memória somar menos de 8 GB**, crie um swap temporário de 8 GB:

```bash
sudo fallocate -l 8G /swap-inboxzero
sudo chmod 600 /swap-inboxzero
sudo mkswap /swap-inboxzero
sudo swapon /swap-inboxzero
```

Depois da instalação ele pode ser removido com `sudo swapoff /swap-inboxzero && sudo rm /swap-inboxzero`.

**Confira se a porta 3000 está livre:**

```bash
sudo ss -ltnp | grep ':3000 ' || echo "porta 3000 livre"
```

Se estiver ocupada, você vai informar outra porta no instalador (por exemplo 3100) e usá-la no lugar de 3000 nas próximas etapas.

---

## Etapa 2: publique o endereço com HTTPS

O Google só aceita login em endereços com HTTPS. Escolha **uma** das opções.

### Opção A: Cloudflare Tunnel (não precisa abrir portas no roteador)

Use esta opção se o seu domínio está na Cloudflare.

1. Acesse <https://one.dash.cloudflare.com> > **Redes** > **Túneis**.
2. Se ainda não houver um túnel neste servidor, clique em **Criar um túnel** > **Cloudflared** e siga as instruções da tela para instalá-lo no servidor.
3. Abra o túnel e vá em **Aplicativos publicados** (ou "Public Hostname") > **Adicionar**.
4. Preencha:
   - **Subdomínio:** por exemplo `email`
   - **Domínio:** o seu domínio
   - **Tipo do serviço:** HTTP
   - **URL:** `http://127.0.0.1:3000` (é obrigatório escrever o `http://`)
5. Salve. A Cloudflare cria o endereço e o HTTPS sozinha.

### Opção B: Caddy (servidor com IP público e portas 80 e 443 livres)

1. Crie no seu provedor de DNS um registro **A** de `SEU-DOMINIO` apontando para o IP do servidor.
2. Instale o Caddy: <https://caddyserver.com/docs/install>.
3. Coloque isto em `/etc/caddy/Caddyfile`:

   ```
   SEU-DOMINIO {
       reverse_proxy 127.0.0.1:3000
   }
   ```

4. Rode `sudo systemctl reload caddy`.

Nas duas opções, bloqueie o acesso externo direto à porta 3000 no firewall do provedor ou do roteador. Regras do `ufw` não valem para portas publicadas pelo Docker.

---

## Etapa 3: crie o projeto no Google Cloud

Faça esta etapa no computador, com a **conta Gmail pessoal**.

### 3.1 Criar o projeto

1. Acesse <https://console.cloud.google.com>.
2. No topo, clique no seletor de projetos > **Novo projeto**.
3. Dê um nome, por exemplo `InboxZero`, e clique em **Criar**.
4. Confira se o novo projeto aparece selecionado no topo da página. **Todas as etapas a seguir devem ser feitas nele.**

### 3.2 Ativar a Gmail API

1. Acesse <https://console.cloud.google.com/apis/library/gmail.googleapis.com>.
2. Clique em **Ativar**.

### 3.3 Configurar a tela de permissão

1. Acesse <https://console.cloud.google.com/auth/overview> e clique em **Começar**.
2. Preencha:
   - **Nome do app:** `Inbox Zero`
   - **E-mail de suporte:** o seu
   - **Público-alvo:** **Externo**
   - **Dados de contato:** o seu e-mail
3. Aceite os termos e clique em **Criar**.

### 3.4 Adicionar os escopos

1. Acesse **Acesso a dados**: <https://console.cloud.google.com/auth/scopes>.
2. Clique em **Adicionar ou remover escopos**.
3. No campo **Adicionar escopos manualmente**, cole as quatro linhas abaixo e clique em **Adicionar à tabela**:

   ```
   https://www.googleapis.com/auth/userinfo.profile
   https://www.googleapis.com/auth/userinfo.email
   https://www.googleapis.com/auth/gmail.modify
   https://www.googleapis.com/auth/gmail.settings.basic
   ```

4. Clique em **Atualizar** e depois em **Salvar**.

### 3.5 Adicionar os usuários de teste

Enquanto o app não passa pela verificação do Google, só os e-mails cadastrados aqui conseguem entrar.

1. Acesse **Público-alvo**: <https://console.cloud.google.com/auth/audience>.
2. Em **Usuários de teste**, clique em **Adicionar usuários**.
3. Informe todos os e-mails que vão usar o sistema, inclusive e-mails de empresa, e salve.

### 3.6 Criar o ID do cliente OAuth

1. Acesse **Clientes**: <https://console.cloud.google.com/auth/clients> > **Criar cliente**.
2. **Tipo de aplicativo:** Aplicativo da Web. **Nome:** `Inbox Zero`.
3. Em **Origens JavaScript autorizadas**, adicione:

   ```
   https://SEU-DOMINIO
   ```

4. Em **URIs de redirecionamento autorizados**, adicione os dois:

   ```
   https://SEU-DOMINIO/api/auth/callback/google
   https://SEU-DOMINIO/api/google/linking/callback
   ```

   Os endereços precisam ser idênticos, com `https://` e sem barra no final.

5. Clique em **Criar**.
6. **Copie agora** o **ID do cliente** e a **Chave secreta do cliente** e guarde os dois. A chave secreta não pode ser vista de novo.

> **Perdeu a chave secreta?** Abra o cliente, role a parte da direita até **Chaves secretas do cliente** e clique em **Adicionar chave secreta**. Copie a nova na hora. Depois que o sistema estiver funcionando, desative e exclua a antiga.

---

## Etapa 4: crie a chave de IA

### Google Gemini (recomendado para começar)

1. Acesse <https://aistudio.google.com> com a conta Google.
2. Clique em **Get API key** (ou **Chaves de API**) > **Criar chave de API**.
3. Copie e guarde a chave.
4. Abra **Limite de taxa** no menu da esquerda e anote os limites do modelo **Flash Lite** de versão mais recente: as colunas **RPM** (chamadas por minuto) e **RPD** (chamadas por dia). Você vai usá-los no instalador.

### Groq, IA gratuita de reserva (opcional, recomendado)

Quando o Gemini atingir o limite, o sistema passa a usar o Groq.

1. Acesse <https://console.groq.com/keys> e entre com uma conta.
2. Clique em **Create API Key**, copie e guarde a chave.

> **Privacidade:** nos planos gratuitos, os provedores podem usar o conteúdo enviado para melhorar seus produtos, inclusive com revisão humana. Para e-mails de empresa, prefira uma chave paga com limite de gastos.

> **Nunca** mostre suas chaves em prints ou mensagens. Se isso acontecer, exclua a chave e crie outra.

---

## Etapa 5: baixe o projeto no servidor

```bash
cd ~
git clone https://github.com/Admsmartfit/inbox-zero.git
cd inbox-zero
```

Se a pasta já existir, atualize-a:

```bash
cd ~/inbox-zero && git pull
```

---

## Etapa 6: execute o instalador

```bash
bash instalar.sh
```

O instalador faz uma pergunta por vez e confere cada resposta. Se você errar, ele pergunta de novo. Nos campos de chave secreta, **o texto não aparece enquanto você cola**; é normal, basta colar e apertar Enter.

| Pergunta | O que responder |
|---|---|
| URL pública | `https://SEU-DOMINIO` |
| Porta local do servidor | Enter (3000), ou a porta escolhida na etapa 1 |
| Provedor de e-mail | `1` (Gmail) |
| GOOGLE_CLIENT_ID | O ID do cliente da etapa 3.6, colado **uma única vez** |
| GOOGLE_CLIENT_SECRET | A chave secreta da etapa 3.6 |
| Nome do tópico do Pub/Sub | Enter para pular (veja "Gmail em tempo real" mais abaixo) |
| Provedor de IA | `2` (Google Gemini) |
| GOOGLE_API_KEY | A chave da etapa 4 |
| Nome do modelo | Enter para aceitar o padrão. O instalador testa a chave e o modelo e avisa se algo estiver errado |
| Máximo de chamadas por minuto | Um pouco abaixo do RPM anotado. Ex.: RPM 15 → `14` |
| Máximo de chamadas por dia | Um pouco abaixo do RPD anotado. Ex.: RPD 500 → `480` |
| Adicionar o Groq como reserva? | `s` se você criou a chave do Groq; senão, Enter |
| GROQ_API_KEY, modelo e limites | A chave do Groq; nos demais, Enter para aceitar os padrões |
| E-mails autorizados | Os e-mails que podem usar o sistema, separados por vírgula. **Não deixe em branco**: qualquer pessoa com o endereço poderia usar sua chave de IA |

Depois das perguntas, o instalador gera as senhas, salva a configuração e **compila o sistema**. Isso leva de 20 a 60 minutos. Para acompanhar em outro terminal:

```bash
tail -f ~/inbox-zero/instalacao.log
```

No fim, ele mostra um resumo com o endereço de acesso e os URIs que precisam estar cadastrados no Google.

---

## Etapa 7: entre no sistema

1. Abra `https://SEU-DOMINIO/login` no navegador.
2. Clique em **Entrar com o Google** e escolha um dos e-mails autorizados.
3. O Google vai avisar que **o app não foi verificado**. Clique em **Avançado** > **Acessar Inbox Zero (não seguro)**. É o esperado para um app próprio.
4. Marque **todas** as permissões e clique em **Continuar**.
5. Siga a configuração inicial na tela.

---

## Etapa 8: arrumação final

- [ ] Guarde uma cópia de `~/inbox-zero/apps/web/.env` em local seguro. **Sem ele, os dados salvos não podem ser lidos.**
- [ ] Se você criou uma chave secreta nova do Google, desative e exclua a antiga no Google Cloud.
- [ ] Se criou o swap temporário na etapa 1, remova-o:
      `sudo swapoff /swap-inboxzero && sudo rm /swap-inboxzero`
- [ ] Confira se a porta 3000 não está acessível de fora da sua rede.

---

## Gmail em tempo real (opcional)

Sem esta configuração, o sistema confere a caixa de entrada de tempos em tempos. Com ela, as regras agem assim que o e-mail chega, mas o consumo de IA aumenta.

1. No Google Cloud, ative a [Pub/Sub API](https://console.cloud.google.com/apis/library/pubsub.googleapis.com).
2. Crie um [tópico](https://console.cloud.google.com/cloudpubsub/topic/list), por exemplo `inbox-zero`.
3. Abra o tópico > **Permissões** > **Adicionar principal**: `gmail-api-push@system.gserviceaccount.com`, com o papel **Publicador do Pub/Sub**.
4. Crie uma **assinatura** do tipo **Push** com o endereço mostrado no resumo do instalador.
5. Execute `bash instalar.sh` de novo e, na pergunta do tópico, informe `projects/ID-DO-PROJETO/topics/inbox-zero`.

## Controlar o consumo de IA

- **Quem pode usar:** só os e-mails autorizados no instalador conseguem criar conta.
- **Modelo econômico:** com o Gemini, o modelo mais barato é usado em todas as tarefas. Com outros provedores, escolha "Econômico" no instalador.
- **Limites por minuto e por dia:** quando um modelo atinge o limite, o sistema passa para o próximo da lista, por exemplo do Gemini para o Groq. Se todos atingirem o limite, a IA para até o limite ser liberado, sem sobrecarregar o servidor. O limite diário do Google reinicia à meia-noite do horário do Pacífico, por volta das 4h ou 5h em Brasília.
- **Mudar os limites depois:** edite `AI_MODEL_LIMITS` em `apps/web/.env` (formato `provedor:modelo=porMinuto/porDia`, separados por vírgula) e rode `docker compose up -d`. Ou execute `bash instalar.sh` de novo.
- **Cada usuário com a própria chave:** cada pessoa pode cadastrar a própria chave em **Configurações > IA**. O consumo dela sai da cota dela.
- **Teto de gastos (chave paga do Gemini):** defina um limite em [Cotas](https://console.cloud.google.com/iam-admin/quotas), filtrando por "Generative Language API", e crie um [alerta de orçamento](https://console.cloud.google.com/billing/budgets).

## Comandos do dia a dia

Rode sempre dentro de `~/inbox-zero`:

| Para | Comando |
|---|---|
| Ver se está tudo rodando | `docker compose ps` |
| Ver os registros do sistema | `docker compose logs -f web` |
| Ver quando a IA atinge o limite | `docker compose logs web \| grep -i "limit reached"` |
| Reiniciar | `docker compose restart` |
| Parar | `docker compose stop` |
| Atualizar para uma versão nova | `git pull && bash instalar.sh` (as respostas e os dados são mantidos) |

## Problemas comuns

| Problema | O que fazer |
|---|---|
| `redirect_uri_mismatch` ao entrar | Os URIs da etapa 3.6 precisam ser idênticos aos do resumo do instalador, com `https://` e sem barra no final. |
| "Acesso bloqueado" ou "app não verificado" sem opção de continuar | O e-mail não está nos usuários de teste (etapa 3.5). Se for e-mail de empresa, o administrador pode estar bloqueando apps externos: peça a ele para liberar o ID do cliente em Segurança > Controles de API. |
| "Você não tem acesso ao Google Cloud" | A conta é de empresa e o administrador bloqueou o Google Cloud. Use uma conta Gmail pessoal na etapa 3. |
| O instalador recusa o Client ID | Cole o ID apenas uma vez, sem espaços. Ele termina em `.apps.googleusercontent.com`. |
| "Modelo não encontrado" no teste da IA | Confira o nome exato no AI Studio: abra o modelo e clique em **Get code**. |
| A compilação para sem explicação | Geralmente falta memória. Crie o swap da etapa 1 e execute o instalador de novo. |
| O endereço não abre | Rode `docker compose ps` e `docker compose logs -f web`. Na Cloudflare, confira se a URL do serviço é `http://127.0.0.1:3000`. |
| A IA parou de responder | Os limites do dia foram atingidos. Espere a liberação ou aumente os limites (veja "Controlar o consumo de IA"). |
| Mudar domínio, chaves ou IA | Execute `bash instalar.sh` de novo. Seus dados são mantidos. |

**Licença:** o projeto usa a AGPL-3.0 com termos adicionais. Empresas com 5 ou mais usuários precisam de uma licença comercial da Inbox Zero Inc., e é proibido vender o acesso ao sistema. Veja o arquivo [LICENSE](LICENSE).
