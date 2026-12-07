#!/usr/bin/env bash
# Valida o ruleset próprio contra os 15 casos (10 positivos, 5 negativos) usando o
# MESMO semgrep do medidor (imagem experimento-medidor). Grava resultado-validacao.txt.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
SAIDA="$DIR/resultado-validacao.txt"
JSON="$(docker run --rm -v "$DIR:/sp:ro" -w /sp experimento-medidor:1 \
  semgrep scan --config nestjs-segredos.yml --json --metrics=off --disable-version-check casos 2>/dev/null)"
{
  echo "Validação do ruleset nestjs-segredos.yml — $(date '+%Y-%m-%d %H:%M:%S %z')"
  echo "semgrep: $(docker run --rm experimento-medidor:1 semgrep --version)"
  echo "sha256 do ruleset: $(sha256sum "$DIR/nestjs-segredos.yml" | cut -d' ' -f1)"
  echo
} > "$SAIDA"
falhas=0
# positivos: cada linha "esperado: <regra>" precisa de um achado daquela regra naquela linha
while IFS=: read -r num linha; do
  caso="$(sed -E 's|.*// (P[0-9]+) esperado: ([a-z-]+).*|\1 \2|' <<< "$linha")"
  id="${caso%% *}"; regra="${caso##* }"
  if jq -e --argjson l "$num" --arg r "$regra" \
      '.results[] | select(.path=="casos/positivos.ts" and .start.line==$l and (.check_id|endswith($r)))' \
      <<< "$JSON" >/dev/null; then
    echo "OK     $id (linha $num) acusado por $regra" >> "$SAIDA"
  else
    echo "FALHOU $id (linha $num) NÃO acusado por $regra" >> "$SAIDA"; falhas=$((falhas+1))
  fi
done < <(grep -nE '// P[0-9]+ esperado:' "$DIR/casos/positivos.ts")
# negativos: nenhum achado
while IFS=: read -r num linha; do
  id="$(sed -E 's|.*// (N[0-9]+).*|\1|' <<< "$linha")"
  achados="$(jq --argjson l "$num" '[.results[] | select(.path=="casos/negativos.ts" and .start.line==$l)] | length' <<< "$JSON")"
  if [[ "$achados" -eq 0 ]]; then
    echo "OK     $id (linha $num) sem achado" >> "$SAIDA"
  else
    echo "FALHOU $id (linha $num) acusado indevidamente ($achados achado(s))" >> "$SAIDA"; falhas=$((falhas+1))
  fi
done < <(grep -nE '// N[0-9]+' "$DIR/casos/negativos.ts")
echo >> "$SAIDA"
if [[ $falhas -eq 0 ]]; then echo "RESULTADO: 15/15 casos conforme o esperado" >> "$SAIDA"; else echo "RESULTADO: $falhas caso(s) divergente(s)" >> "$SAIDA"; fi
cat "$SAIDA"
[[ $falhas -eq 0 ]]
