#!/usr/bin/env bash
# Sobe o Balcão inteiro (banco, migrations, seed, API, worker e front) para ESTA cópia do
# repositório. Pode ser rodado várias vezes seguidas e em várias worktrees ao mesmo tempo.
set -euo pipefail
set -m
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

mkdir -p "$STATE_DIR" "$LOG_DIR" "$UPLOAD_DIR"
cd "$ROOT"

for tool in node npm docker curl shasum; do
  command -v "$tool" >/dev/null || { echo "Falta o programa: $tool" >&2; exit 1; }
done

# 1. reinício limpo dos processos desta cópia (o banco continua se já estiver no ar)
stop_processes

# 2. portas: reaproveita as da última subida quando ainda estão livres
API_PORT=""; WEB_PORT=""; DB_PORT=""
[ -f "$STATE_FILE" ] && source "$STATE_FILE"

db_running=$(compose ps --status running -q db 2>/dev/null || true)
if [ -z "$db_running" ]; then DB_PORT=$(pick_port "${DB_PORT:-5432}"); fi
API_PORT=$(pick_port "${API_PORT:-4000}")
WEB_PORT=$(pick_port "${WEB_PORT:-5173}")
while [ "$API_PORT" = "$WEB_PORT" ] || [ "$API_PORT" = "$DB_PORT" ]; do API_PORT=$(pick_port ""); done
while [ "$WEB_PORT" = "$DB_PORT" ]; do WEB_PORT=$(pick_port ""); done
printf 'API_PORT=%s\nWEB_PORT=%s\nDB_PORT=%s\n' "$API_PORT" "$WEB_PORT" "$DB_PORT" > "$STATE_FILE"
export DB_PORT

# 3. dependências (npm ci respeita os lockfiles como estão)
for dir in . api web; do
  [ -d "$ROOT/$dir/node_modules" ] || (cd "$ROOT/$dir" && npm ci --no-audit --no-fund)
done

# 4. banco (um Postgres por cópia, com volume próprio)
compose up -d --wait db

# 5. configuração da API desta cópia (api/.env é gerado e não vai para o Git)
DB_URL="postgresql://balcao:balcao@localhost:$DB_PORT/balcao"
cat > "$ROOT/api/.env" <<ENV
DATABASE_URL=$DB_URL
DATABASE_URL_TEST=postgresql://balcao:balcao@localhost:$DB_PORT/balcao_test
JWT_SECRET=dev-secret
AI_MODE=fake
OPENAI_API_KEY=
UPLOAD_DIR=$UPLOAD_DIR
PORT=$API_PORT
TRIAGE_INTERVAL_MS=2000
CORS_ORIGIN=http://localhost:$WEB_PORT
ENV

# 6. migrations e seed (a seed é idempotente)
(
  cd "$ROOT/api"
  set -a; source .env; set +a
  npx prisma generate >/dev/null
  npx prisma migrate deploy
  npm run seed
)

# 7. API, worker e front, cada um no seu grupo de processos
(
  cd "$ROOT/api"
  nohup ./node_modules/.bin/tsx --env-file=.env src/main.ts >> "$LOG_DIR/api.log" 2>&1 &
  echo $! > "$STATE_DIR/api.pid"
  nohup ./node_modules/.bin/tsx --env-file=.env src/jobs/triage-worker.ts >> "$LOG_DIR/worker.log" 2>&1 &
  echo $! > "$STATE_DIR/worker.pid"
)
(
  cd "$ROOT/web"
  WEB_PORT=$WEB_PORT VITE_API_URL="http://localhost:$API_PORT" \
    nohup ./node_modules/.bin/vite >> "$LOG_DIR/web.log" 2>&1 &
  echo $! > "$STATE_DIR/web.pid"
)

# 8. espera ficar de pé
wait_for() {
  local url=$1 name=$2 pidname=$3
  for _ in $(seq 1 60); do
    # o processo desta cópia precisa estar vivo: senão a resposta pode ser de outra cópia
    if ! kill -0 "$(cat "$STATE_DIR/$pidname.pid")" 2>/dev/null; then
      echo "$name morreu ao iniciar. Veja $LOG_DIR/$pidname.log" >&2
      exit 1
    fi
    curl -fsS "$url" >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "$name não respondeu em 60s. Veja $LOG_DIR" >&2
  exit 1
}
wait_for "http://localhost:$API_PORT/api/health" "A API" api
wait_for "http://localhost:$WEB_PORT" "O front" web

# 9. hook de pre-commit (vale para todas as worktrees do repositório)
if git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  chmod +x "$ROOT/.githooks/pre-commit"
  git -C "$ROOT" config core.hooksPath .githooks
fi

cat <<INFO

Balcão no ar (cópia $COPY_ID)
  Front:  http://localhost:$WEB_PORT
  API:    http://localhost:$API_PORT   (saúde: /api/health)
  Banco:  $DB_URL   (projeto docker $PROJECT)
  Anexos: $UPLOAD_DIR
  Logs:   $LOG_DIR
  Contas: admin@balcao.dev / Admin@123 | agente@balcao.dev / Agente@123 | cliente@balcao.dev / Cliente@123
  Derrubar: npm run down
INFO
