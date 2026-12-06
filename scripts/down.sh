#!/usr/bin/env bash
# Derruba tudo que o "npm run up" iniciou NESTA cópia (processos e container do banco).
# Não mexe em outras cópias. Use --purge para apagar também o volume do banco e os anexos.
set -euo pipefail
set -m
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

stop_processes

if command -v docker >/dev/null; then
  if [ "${1:-}" = "--purge" ]; then
    compose down --volumes --remove-orphans
    rm -rf "$UPLOAD_DIR"
  else
    compose down --remove-orphans
  fi
fi

echo "Cópia $COPY_ID derrubada."
