#!/usr/bin/env bash
# Aplica ou desfaz o exemplo de violação de uma regra própria (G11 ou G12).
# Uso: bash scripts/exemplo-violacao.sh G11 aplicar   |   bash scripts/exemplo-violacao.sh G11 desfazer
set -euo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
case "${1:-}" in
  G11) dir="$ROOT/gates/exemplos/G11-console-log" ;;
  G12) dir="$ROOT/gates/exemplos/G12-dominio-isolado" ;;
  *) echo "Uso: $0 <G11|G12> <aplicar|desfazer>" >&2; exit 2 ;;
esac
acao="${2:-}"
while IFS= read -r modelo; do
  alvo="$ROOT/${modelo#"$dir"/}"
  alvo="${alvo%.modelo}"
  case "$acao" in
    aplicar) mkdir -p "$(dirname "$alvo")"; cp "$modelo" "$alvo"; echo "criado: ${alvo#"$ROOT"/}" ;;
    desfazer) rm -f "$alvo"; echo "removido: ${alvo#"$ROOT"/}" ;;
    *) echo "Uso: $0 <G11|G12> <aplicar|desfazer>" >&2; exit 2 ;;
  esac
done < <(find "$dir" -name '*.modelo' -type f)
[ "$acao" = aplicar ] && echo "Agora rode: npm run gates   (deve reprovar com ${1})"
exit 0
