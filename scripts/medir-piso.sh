#!/usr/bin/env bash
# Uso: scripts/medir-piso.sh
# Mede (no container medidor) as vulnerabilidades do npm audit na base e grava
# resultados/piso-base.json. O medir.sh já recalcula o piso a cada medição; este
# script serve para consultar o piso atual a qualquer momento.
source "$(dirname "$0")/lib/comum.sh"
requer_comandos
mkdir -p "$RAIZ/resultados"
VAZIO="$(mktemp -d -p "$RAIZ" .vazio-XXXXXX)"
EXEC_DIR="$VAZIO" OCULTOS_DIR="$VAZIO" SAIDA_DIR="$RAIZ/resultados" BASE_DIR="$RAIZ/base" \
  COMPOSE_IGNORE_ORPHANS=true docker compose -f "$RAIZ/docker-compose.medidor.yml" --project-directory "$RAIZ" \
  run --rm -T medidor bash -c 'mkdir -p /tmp/p && cp /base/package.json /base/package-lock.json /tmp/p/ && cd /tmp/p && npm audit --json --package-lock-only > /saida/piso-base.json; true'
rmdir "$VAZIO"
jq '{data: now | todate, vulnerabilidades: .metadata.vulnerabilities}' "$RAIZ/resultados/piso-base.json"
