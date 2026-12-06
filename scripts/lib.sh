#!/usr/bin/env bash
# Funções comuns de up.sh e down.sh. Cada cópia do repositório (worktree) tem o seu
# próprio nome de projeto, portas, banco, anexos e processos, guardados em .balcao/.
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
STATE_DIR="$ROOT/.balcao"
STATE_FILE="$STATE_DIR/estado.env"
LOG_DIR="$STATE_DIR/logs"
UPLOAD_DIR="$STATE_DIR/uploads"

slug=$(basename "$ROOT" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '-' | sed 's/^-*//; s/-*$//' | cut -c1-24)
hash=$(printf '%s' "$ROOT" | shasum | cut -c1-6)
COPY_ID="${slug:-copia}-$hash"
PROJECT="balcao-$COPY_ID"

compose() {
  DB_PORT="${DB_PORT:-5432}" docker compose -p "$PROJECT" -f "$ROOT/docker-compose.yml" "$@"
}

# Sai com 0 se a porta estiver livre.
port_free() {
  node -e "
    const s = require('net').createServer();
    s.once('error', () => process.exit(1));
    s.listen(+process.argv[1], () => s.close(() => process.exit(0)));
  " "$1"
}

# Escolhe uma porta: a preferida se estiver livre, senão uma qualquer livre.
pick_port() {
  local preferred=$1
  if [ -n "$preferred" ] && port_free "$preferred"; then
    echo "$preferred"
    return
  fi
  node -e "
    const s = require('net').createServer();
    s.listen(0, () => { console.log(s.address().port); s.close(); });
  "
}

stop_pidfile() {
  local file="$STATE_DIR/$1.pid"
  [ -f "$file" ] || return 0
  local pid
  pid=$(cat "$file")
  if kill -0 "$pid" 2>/dev/null; then
    # cada processo roda no seu próprio grupo (set -m): derruba o grupo inteiro
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.3
    done
    kill -KILL -- "-$pid" 2>/dev/null || true
  fi
  rm -f "$file"
}

stop_processes() {
  stop_pidfile web
  stop_pidfile worker
  stop_pidfile api
}
