#!/usr/bin/env bash
# Instalador do Inbox Zero em português para servidores Linux com Docker.
set -Eeuo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

ENV_FILE="apps/web/.env"
ENV_TEMPLATE="apps/web/.env.example"
ROOT_ENV=".env"
DB_VOLUME="inbox-zero-services_database-data"
LOG_FILE="instalacao.log"

if [[ -t 1 ]]; then
  BOLD=$'\e[1m' GREEN=$'\e[32m' YELLOW=$'\e[33m' RED=$'\e[31m' BLUE=$'\e[36m' RESET=$'\e[0m'
else
  BOLD="" GREEN="" YELLOW="" RED="" BLUE="" RESET=""
fi

title() { printf '\n%s== %s ==%s\n' "$BOLD$BLUE" "$1" "$RESET"; }
ok() { printf '%s✔%s %s\n' "$GREEN" "$RESET" "$1"; }
warn() { printf '%s!%s %s\n' "$YELLOW" "$RESET" "$1"; }
fail() { printf '%s✖ %s%s\n' "$RED" "$1" "$RESET" >&2; exit 1; }

main() {
  printf '%sInstalador do Inbox Zero (Português do Brasil)%s\n' "$BOLD" "$RESET"
  check_requirements
  check_existing_install
  ask_questions
  write_env
  start_containers
  wait_for_app
  print_summary
}

check_requirements() {
  title "1/5 Verificando o sistema"
  local missing=0 cmd
  for cmd in git docker openssl curl; do
    if command -v "$cmd" >/dev/null 2>&1; then
      ok "$cmd encontrado"
    else
      missing=1
      warn "$cmd não está instalado. $(install_hint "$cmd")"
    fi
  done
  if command -v docker >/dev/null 2>&1; then
    if docker compose version >/dev/null 2>&1; then
      ok "docker compose encontrado"
    else
      missing=1
      warn "O plugin 'docker compose' não está instalado. $(install_hint compose)"
    fi
  fi
  ((missing == 0)) || fail "Instale os itens acima e execute o instalador novamente."

  docker info >/dev/null 2>&1 ||
    fail "Não foi possível acessar o Docker. Verifique se ele está em execução (sudo systemctl start docker) e se você tem permissão (execute com sudo ou entre no grupo docker)."

  local version
  version=$(docker compose version --short 2>/dev/null | sed 's/^v//')
  if [[ "$(printf '%s\n' 2.24.0 "$version" | sort -V | head -n1)" != "2.24.0" ]]; then
    fail "É necessário o Docker Compose 2.24 ou mais novo (encontrado: $version)."
  fi

  if [[ -r /proc/meminfo ]]; then
    local mem_mb disk_gb
    mem_mb=$(awk '/^(MemTotal|SwapTotal):/ {s += $2} END {print int(s / 1024)}' /proc/meminfo)
    ((mem_mb >= 7500)) ||
      warn "Este servidor tem ${mem_mb} MB de memória (RAM + swap). A compilação pode falhar com menos de 8 GB; considere adicionar swap."
    disk_gb=$(df -Pk . | awk 'NR == 2 {print int($4 / 1024 / 1024)}')
    ((disk_gb >= 20)) || warn "Há apenas ${disk_gb} GB livres em disco. O recomendado são 20 GB."
  fi
}

install_hint() {
  case "$1" in
    docker | compose) echo "Veja: https://docs.docker.com/engine/install/" ;;
    *) echo "No Ubuntu/Debian: sudo apt install $1" ;;
  esac
}

check_existing_install() {
  if [[ -f "$ENV_FILE" ]]; then
    warn "Já existe uma configuração em $ENV_FILE."
    echo "  As senhas e chaves de criptografia atuais serão mantidas, para não perder seus dados."
    confirm "Deseja refazer a configuração?" || fail "Instalação cancelada. Nada foi alterado."
  elif docker volume inspect "$DB_VOLUME" >/dev/null 2>&1; then
    fail "Existe um banco de dados de uma instalação anterior ($DB_VOLUME), mas o arquivo $ENV_FILE com a senha dele não foi encontrado. Restaure esse arquivo antes de continuar."
  fi

  if [[ -e "$ROOT_ENV" && ! -L "$ROOT_ENV" ]] && ! grep -q '^# Gerado pelo instalar.sh' "$ROOT_ENV"; then
    fail "Já existe um arquivo .env na raiz que não foi criado por este instalador. Mova-o para outro lugar e tente de novo."
  fi
}

ask_questions() {
  title "2/5 Endereço de acesso"
  echo "Endereço HTTPS público do sistema, por exemplo: https://email.seudominio.com"
  while true; do
    ask BASE_URL "URL pública"
    BASE_URL="${BASE_URL%/}"
    [[ "$BASE_URL" =~ ^https://([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(:[0-9]{1,5})?$ ]] && break
    warn "URL inválida. Use https:// e apenas o domínio, sem caminho no final."
  done
  while true; do
    ask WEB_PORT "Porta local do servidor" "3000"
    [[ "$WEB_PORT" =~ ^[1-9][0-9]{0,4}$ ]] && ((WEB_PORT <= 65535)) && break
    warn "Porta inválida. Use um número de 1 a 65535."
  done

  title "3/5 Provedor de e-mail"
  choose MAIL_PROVIDER "Qual é o seu provedor de e-mail principal?" "Gmail (Google)" "Outlook (Microsoft)"
  GOOGLE_ID="skipped" GOOGLE_SECRET="skipped" PUBSUB_TOPIC="projects/nao-configurado/topics/nao-configurado"
  MS_ID="" MS_SECRET="" MS_TENANT=""
  if [[ "$MAIL_PROVIDER" == 1 ]]; then
    echo "Crie as chaves em: https://console.cloud.google.com/apis/credentials"
    while true; do
      ask GOOGLE_ID "GOOGLE_CLIENT_ID"
      [[ "$GOOGLE_ID" =~ ^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$ ]] && break
      warn "Client ID inválido. Ele tem o formato 123456-abc123.apps.googleusercontent.com (cole apenas uma vez)."
    done
    ask_secret GOOGLE_SECRET "GOOGLE_CLIENT_SECRET"
    echo "Tópico do Pub/Sub: permite processar os e-mails assim que chegam. Você pode configurar depois."
    while true; do
      ask PUBSUB_TOPIC "Nome do tópico (Enter para pular)" "$PUBSUB_TOPIC"
      [[ "$PUBSUB_TOPIC" =~ ^projects/[^/]+/topics/[^/]+$ ]] && break
      warn "Use o formato projects/SEU-PROJETO/topics/SEU-TOPICO"
    done
  else
    echo "Crie as chaves em: https://portal.azure.com (Microsoft Entra ID > Registros de aplicativo)"
    while true; do
      ask MS_ID "MICROSOFT_CLIENT_ID"
      is_uuid "$MS_ID" && break
      warn "O ID do aplicativo tem o formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
    done
    ask_secret MS_SECRET "MICROSOFT_CLIENT_SECRET (o Valor, não o ID do segredo)"
    while true; do
      ask MS_TENANT "ID do locatário (Enter para aceitar qualquer conta Microsoft)" "common"
      [[ "$MS_TENANT" == common ]] || is_uuid "$MS_TENANT" && break
      warn "Informe um ID válido ou apenas pressione Enter."
    done
  fi

  title "4/5 Inteligência artificial"
  local choice
  choose choice "Qual provedor de IA deseja usar?" "OpenAI" "Google Gemini" "Anthropic (Claude)"
  case "$choice" in
    1) AI_PROVIDER="openai" AI_KEY_NAME="OPENAI_API_KEY" ;;
    2) AI_PROVIDER="google" AI_KEY_NAME="GOOGLE_API_KEY" ;;
    3) AI_PROVIDER="anthropic" AI_KEY_NAME="ANTHROPIC_API_KEY" ;;
  esac
  ask_secret AI_KEY "$AI_KEY_NAME"

  AI_MODEL="" AI_LIMITS=""
  if [[ "$AI_PROVIDER" == google ]]; then
    echo
    echo "Modelo do Gemini. No plano gratuito, o 3.5 Flash Lite tem a maior cota (veja em aistudio.google.com > Limite de taxa)."
    while true; do
      ask AI_MODEL "Nome do modelo" "gemini-3.5-flash-lite"
      test_gemini "$AI_KEY" "$AI_MODEL" && break
      confirm "Usar mesmo assim?" && break
      ask_secret AI_KEY "$AI_KEY_NAME"
    done
    echo
    echo "Limites de uso deste modelo. Use números um pouco abaixo dos que aparecem no AI Studio,"
    echo "para o sistema mudar para a reserva antes de o Google recusar as chamadas."
    ask_limits AI_LIMITS 14 480
    AI_PROFILE=1
  else
    echo
    choose AI_PROFILE "Como a IA deve equilibrar qualidade e consumo?" \
      "Econômico: usa o modelo mais barato em tudo (recomendado para planos com limite)" \
      "Padrão: modelo mais forte para tarefas principais e rascunhos de resposta"
  fi

  title "IA gratuita de reserva (opcional)"
  echo "Quando a IA principal atingir o limite, o sistema passa a usar o Groq, que tem plano gratuito."
  echo "Crie a chave em: https://console.groq.com/keys"
  GROQ_KEY="" GROQ_MODEL="" GROQ_LIMITS=""
  if confirm "Adicionar o Groq como reserva?"; then
    ask_secret GROQ_KEY "GROQ_API_KEY"
    while true; do
      ask GROQ_MODEL "Modelo do Groq (veja os gratuitos em console.groq.com/docs/models)" "openai/gpt-oss-120b"
      test_groq "$GROQ_KEY" "$GROQ_MODEL" && break
      confirm "Usar mesmo assim?" && break
      ask_secret GROQ_KEY "GROQ_API_KEY"
    done
    ask_limits GROQ_LIMITS 25 900
  fi
  echo
  warn "Nos planos gratuitos, o Google e outros provedores podem usar o conteúdo enviado para melhorar seus produtos."

  echo
  echo "Quem pode criar conta? Informe os e-mails separados por vírgula."
  echo "Se deixar em branco, qualquer pessoa com o endereço poderá entrar e usar sua chave de IA."
  while true; do
    ask ALLOWED_EMAILS "E-mails autorizados (Enter para liberar todos)" " "
    ALLOWED_EMAILS="${ALLOWED_EMAILS//[[:space:]]/}"
    [[ -z "$ALLOWED_EMAILS" || "$ALLOWED_EMAILS" =~ ^[^,@]+@[^,@]+\.[^,@]+(,[^,@]+@[^,@]+\.[^,@]+)*$ ]] && break
    warn "Lista inválida. Exemplo: ana@empresa.com,joao@empresa.com"
  done
}

write_env() {
  title "5/5 Gerando a configuração e iniciando"
  umask 077
  local previous="" tmp secret
  if [[ -f "$ENV_FILE" ]]; then
    previous="$ENV_FILE.backup-$(date +%Y%m%d-%H%M%S)"
    cp -p "$ENV_FILE" "$previous"
    ok "Cópia da configuração anterior: $previous"
  fi

  tmp=$(mktemp "$ENV_FILE.XXXXXX")
  trap 'rm -f "${tmp:-}"' EXIT
  tr -d '\r' <"$ENV_TEMPLATE" >"$tmp"

  # Estas URLs do modelo apontam para localhost. Sem elas, o Compose usa os
  # endereços internos e a senha gerada abaixo.
  sed -i -E 's/^(DATABASE_URL|DIRECT_URL|REDIS_HTTP_URL)=/# &/' "$tmp"
  # Ativa os modelos recomendados pelo projeto para o provedor escolhido.
  sed -i -E "s/^# ([A-Z]+_LLMS=$AI_PROVIDER:)/\1/" "$tmp"
  grep -q "^DEFAULT_LLMS=$AI_PROVIDER:" "$tmp" || fail "O modelo $ENV_TEMPLATE não tem uma configuração para $AI_PROVIDER."
  local role models limits=""
  for role in DEFAULT ECONOMY CHAT NANO DRAFT; do
    if [[ -n "$AI_MODEL" ]]; then
      models="google:$AI_MODEL"
    elif [[ "$AI_PROFILE" == 1 ]]; then
      models=$(grep -m1 '^ECONOMY_LLMS=' "$tmp" | cut -d= -f2-)
    else
      models=$(grep -m1 "^${role}_LLMS=" "$tmp" | cut -d= -f2-)
    fi
    [[ -n "$GROQ_KEY" && -n "$models" ]] && models="$models,groq:$GROQ_MODEL"
    [[ -n "$models" ]] && set_env "${role}_LLMS" "$models"
  done
  [[ -n "$AI_LIMITS" ]] && limits="google:$AI_MODEL=$AI_LIMITS"
  [[ -n "$GROQ_LIMITS" ]] && limits="${limits:+$limits,}groq:$GROQ_MODEL=$GROQ_LIMITS"
  set_env AI_MODEL_LIMITS "$limits"

  secret=$(keep_or_generate NEXTAUTH_SECRET 32 "$previous" AUTH_SECRET)
  set_env NEXTAUTH_SECRET "$secret"
  set_env AUTH_SECRET "$secret"
  set_env API_KEY_SALT "$(keep_or_generate API_KEY_SALT 32 "$previous")"
  set_env EMAIL_ENCRYPT_SECRET "$(keep_or_generate EMAIL_ENCRYPT_SECRET 32 "$previous")"
  set_env EMAIL_ENCRYPT_SALT "$(keep_or_generate EMAIL_ENCRYPT_SALT 16 "$previous")"
  set_env INTERNAL_API_KEY "$(keep_or_generate INTERNAL_API_KEY 32 "$previous")"
  set_env CRON_SECRET "$(keep_or_generate CRON_SECRET 32 "$previous")"
  set_env POSTGRES_USER postgres
  set_env POSTGRES_DB inboxzero
  # Instalações sem senha definida usavam o padrão "password" do Compose, e o
  # PostgreSQL só aplica a senha ao criar o banco.
  if [[ -n "$previous" ]] && [[ -z "$(read_env POSTGRES_PASSWORD "$previous")" ]] &&
    docker volume inspect "$DB_VOLUME" >/dev/null 2>&1; then
    set_env POSTGRES_PASSWORD password
    warn "O banco existente usa a senha padrão, que foi mantida."
  else
    set_env POSTGRES_PASSWORD "$(keep_or_generate POSTGRES_PASSWORD 32 "$previous")"
  fi
  secret=$(keep_or_generate REDIS_PASSWORD 32 "$previous")
  set_env REDIS_PASSWORD "$secret"
  set_env REDIS_URL "redis://:$secret@redis:6379"
  set_env REDIS_HTTP_TOKEN "$(keep_or_generate REDIS_HTTP_TOKEN 32 "$previous")"

  set_env NEXT_PUBLIC_BASE_URL "$BASE_URL"
  set_env WEB_PORT "$WEB_PORT"
  set_env GOOGLE_CLIENT_ID "$GOOGLE_ID"
  set_env GOOGLE_CLIENT_SECRET "$GOOGLE_SECRET"
  set_env GOOGLE_PUBSUB_TOPIC_NAME "$PUBSUB_TOPIC"
  PUBSUB_TOKEN=$(keep_or_generate GOOGLE_PUBSUB_VERIFICATION_TOKEN 32 "$previous")
  set_env GOOGLE_PUBSUB_VERIFICATION_TOKEN "$PUBSUB_TOKEN"
  set_env MICROSOFT_CLIENT_ID "$MS_ID"
  set_env MICROSOFT_CLIENT_SECRET "$MS_SECRET"
  set_env MICROSOFT_TENANT_ID "$MS_TENANT"
  set_env MICROSOFT_WEBHOOK_CLIENT_STATE "$(keep_or_generate MICROSOFT_WEBHOOK_CLIENT_STATE 32 "$previous")"
  set_env LLM_API_KEY "$AI_KEY"
  set_env "$AI_KEY_NAME" "$AI_KEY"
  set_env GROQ_API_KEY "$GROQ_KEY"
  set_env AUTH_ALLOWED_EMAILS "$ALLOWED_EMAILS"

  mv "$tmp" "$ENV_FILE"
  trap - EXIT
  ok "Configuração salva em $ENV_FILE"

  # O Compose lê este arquivo sozinho, então "docker compose ps", "logs" e
  # "up" funcionam sem opções extras.
  rm -f "$ROOT_ENV"
  {
    echo "# Gerado pelo instalar.sh. Edite $ENV_FILE e execute o instalador de novo."
    echo "COMPOSE_FILE=docker-compose.yml:docker-compose.instalacao.yml"
    echo "COMPOSE_PROFILES=all"
    grep -E '^(NEXT_PUBLIC_BASE_URL|WEB_PORT|POSTGRES_USER|POSTGRES_DB|POSTGRES_PASSWORD|REDIS_PASSWORD|REDIS_HTTP_TOKEN)=' "$ENV_FILE"
  } >"$ROOT_ENV"
}

start_containers() {
  # Variáveis exportadas no terminal teriam prioridade sobre os arquivos .env.
  unset COMPOSE_FILE COMPOSE_PROFILES COMPOSE_PROJECT_NAME INBOX_ZERO_ENV_FILE \
    NEXT_PUBLIC_BASE_URL DATABASE_URL DIRECT_URL REDIS_HTTP_URL REDIS_HTTP_TOKEN \
    UPSTASH_REDIS_URL UPSTASH_REDIS_TOKEN INTERNAL_API_URL \
    POSTGRES_USER POSTGRES_DB POSTGRES_PASSWORD REDIS_PASSWORD
  export WEB_PORT
  docker compose config --quiet || fail "A configuração do Docker Compose é inválida."

  echo "Baixando e compilando o sistema. Na primeira vez isso pode demorar bastante."
  echo "Detalhes: tail -f $LOG_FILE"
  docker compose up -d --build >"$LOG_FILE" 2>&1 &
  local pid=$! start=$SECONDS
  trap 'kill "$pid" 2>/dev/null || true; exit 130' INT TERM
  while kill -0 "$pid" 2>/dev/null; do
    if [[ -t 1 ]]; then
      printf '\r  Trabalhando... %02d:%02d ' $(((SECONDS - start) / 60)) $(((SECONDS - start) % 60))
    fi
    sleep 2
  done
  trap - INT TERM
  echo
  if ! wait "$pid"; then
    tail -n 25 "$LOG_FILE" >&2
    fail "Falha ao iniciar os containers. Veja o arquivo $LOG_FILE."
  fi
  ok "Containers iniciados"
}

wait_for_app() {
  echo "Aguardando o sistema responder..."
  local _
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$WEB_PORT/login" 2>/dev/null; then
      ok "O sistema está no ar"
      return
    fi
    sleep 3
  done
  warn "O sistema ainda não respondeu. Acompanhe com: docker compose logs -f web"
}

print_summary() {
  printf '\n%s=========== Resumo da instalação ===========%s\n' "$BOLD$GREEN" "$RESET"
  echo "Endereço de acesso:  $BASE_URL"
  echo "Endereço local:      http://127.0.0.1:$WEB_PORT"
  echo
  echo "Seu domínio precisa ter um proxy HTTPS (Caddy, Nginx ou Cloudflare Tunnel)"
  echo "apontando para a porta $WEB_PORT. Há um exemplo no LEIAME-INSTALACAO.md."
  echo
  if [[ "$MAIL_PROVIDER" == 1 ]]; then
    printf '%sConfigure no Google Cloud%s (APIs e serviços > Credenciais > seu Client ID)\n' "$BOLD" "$RESET"
    echo "  Origem JavaScript autorizada:"
    echo "    $BASE_URL"
    echo "  URIs de redirecionamento autorizados:"
    echo "    $BASE_URL/api/auth/callback/google"
    echo "    $BASE_URL/api/google/linking/callback"
    echo "    $BASE_URL/api/google/calendar/callback   (opcional: Agenda)"
    echo "    $BASE_URL/api/google/drive/callback      (opcional: Drive)"
    echo "  Ative a Gmail API e, se o app for Externo, adicione seu e-mail como usuário de teste."
    echo "  Pub/Sub, endpoint da assinatura push (contém um token secreto):"
    echo "    $BASE_URL/api/google/webhook?token=$PUBSUB_TOKEN"
  else
    printf '%sConfigure no Microsoft Azure%s (seu aplicativo > Autenticação > Web)\n' "$BOLD" "$RESET"
    echo "  URIs de redirecionamento:"
    echo "    $BASE_URL/api/auth/callback/microsoft"
    echo "    $BASE_URL/api/outlook/linking/callback"
    echo "    $BASE_URL/api/outlook/calendar/callback  (opcional: Calendário)"
    echo "    $BASE_URL/api/outlook/drive/callback     (opcional: OneDrive)"
  fi
  echo
  echo "Comandos úteis (nesta pasta):"
  echo "  docker compose ps            ver o estado"
  echo "  docker compose logs -f web   ver os registros"
  echo "  docker compose stop          parar"
  echo
  warn "Guarde uma cópia segura de $ENV_FILE. Sem ele não é possível ler os dados salvos."
}

# ask VARIAVEL "Pergunta" [padrão]
ask() {
  local __value
  while true; do
    if [[ -n "${3:-}" && "$3" != " " ]]; then
      read -r -p "$2 [$3]: " __value || fail "Entrada encerrada. Instalação cancelada."
    else
      read -r -p "$2: " __value || fail "Entrada encerrada. Instalação cancelada."
    fi
    __value=$(trim "$__value")
    [[ -z "$__value" ]] && __value="${3:-}"
    if [[ -z "$__value" ]]; then
      warn "Este campo é obrigatório."
    elif [[ "$__value" == *[\'\"\\\`]* ]]; then
      warn "O valor não pode conter aspas nem barra invertida."
    else
      printf -v "$1" '%s' "$__value"
      return
    fi
  done
}

ask_secret() {
  local __value
  while true; do
    read -r -s -p "$2 (o texto não aparece ao digitar): " __value || fail "Entrada encerrada. Instalação cancelada."
    echo
    __value=$(trim "$__value")
    if [[ ${#__value} -lt 10 ]]; then
      warn "A chave parece curta demais. Copie-a novamente."
    elif [[ ! "$__value" =~ ^[A-Za-z0-9._~:/+=@-]+$ ]]; then
      warn "A chave contém espaços ou caracteres inesperados. Copie-a novamente."
    else
      printf -v "$1" '%s' "$__value"
      return
    fi
  done
}

# choose VARIAVEL "Pergunta" opção...
choose() {
  local __var="$1" __answer __i=1 __option
  echo "$2"
  shift 2
  for __option in "$@"; do
    echo "  $__i) $__option"
    __i=$((__i + 1))
  done
  while true; do
    read -r -p "Digite o número: " __answer || fail "Entrada encerrada. Instalação cancelada."
    if [[ "$__answer" =~ ^[1-9]$ ]] && ((__answer <= $#)); then
      printf -v "$__var" '%s' "$__answer"
      return
    fi
    warn "Escolha um número de 1 a $#."
  done
}

# ask_limits VARIAVEL porMinutoPadrão porDiaPadrão
ask_limits() {
  local __minute __day
  while true; do
    ask __minute "Máximo de chamadas por minuto (0 = sem limite)" "$2"
    [[ "$__minute" =~ ^[0-9]+$ ]] && break
    warn "Use apenas números."
  done
  while true; do
    ask __day "Máximo de chamadas por dia (0 = sem limite)" "$3"
    [[ "$__day" =~ ^[0-9]+$ ]] && break
    warn "Use apenas números."
  done
  printf -v "$1" '%s/%s' "$__minute" "$__day"
}

test_gemini() {
  local code
  echo "Testando a chave e o modelo no Google..."
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 \
    -H "x-goog-api-key: $1" -H "Content-Type: application/json" \
    -d '{"contents":[{"parts":[{"text":"oi"}]}],"generationConfig":{"maxOutputTokens":5}}' \
    "https://generativelanguage.googleapis.com/v1beta/models/$2:generateContent") || code=000
  report_ai_test "$code"
}

test_groq() {
  local code body
  echo "Testando a chave e o modelo no Groq..."
  body=$(mktemp)
  code=$(curl -s -o "$body" -w '%{http_code}' --max-time 30 \
    -H "Authorization: Bearer $1" "https://api.groq.com/openai/v1/models") || code=000
  # O nome do modelo pode ter barra, então ele é procurado na lista completa.
  [[ "$code" == 200 ]] && ! grep -qF "\"id\":\"$2\"" "$body" && ! grep -qF "\"id\": \"$2\"" "$body" && code=404
  rm -f "$body"
  report_ai_test "$code"
}

report_ai_test() {
  case "$1" in
    200) ok "Chave e modelo funcionando." ;;
    429) ok "Chave válida, mas o limite de hoje já foi atingido." ;;
    404) warn "Modelo não encontrado. Confira o nome exato."; return 1 ;;
    400 | 401 | 403) warn "A chave foi recusada. Confira se copiou a chave certa."; return 1 ;;
    000) warn "Sem conexão com o provedor. Confira a internet do servidor."; return 1 ;;
    *) warn "Resposta inesperada do provedor (código $1)."; return 1 ;;
  esac
}

confirm() {
  local answer
  read -r -p "$1 [s/N]: " answer || return 1
  [[ "$answer" =~ ^([sS]|[sS][iI][mM])$ ]]
}

trim() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  printf '%s' "${value%"${value##*[![:space:]]}"}"
}

is_uuid() {
  [[ "$1" =~ ^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$ ]]
}

read_env() {
  local line value
  line=$(grep -E "^$1=" "$2" | tail -n1 || true)
  value="${line#*=}"
  value="${value%$'\r'}"
  value="${value#[\"\']}"
  printf '%s' "${value%[\"\']}"
}

# keep_or_generate CHAVE BYTES ARQUIVO_ANTERIOR [CHAVE_ALTERNATIVA]
keep_or_generate() {
  local value=""
  if [[ -n "$3" ]]; then
    [[ -n "${4:-}" ]] && value=$(read_env "$4" "$3")
    [[ -n "$value" ]] || value=$(read_env "$1" "$3")
  fi
  [[ -n "$value" ]] || value=$(openssl rand -hex "$2")
  printf '%s' "$value"
}

# Troca a linha da chave no arquivo em montagem ou acrescenta no final. As
# aspas simples impedem que o Compose interprete caracteres como "$".
set_env() {
  local next
  next=$(mktemp "$ENV_FILE.XXXXXX")
  KEY="$1" VALUE="$2" awk '
    BEGIN { key = ENVIRON["KEY"]; line = key "=\047" ENVIRON["VALUE"] "\047" }
    index($0, key "=") == 1 { if (!done) print line; done = 1; next }
    { print }
    END { if (!done) print line }
  ' "$tmp" >"$next"
  mv "$next" "$tmp"
}

main "$@"
