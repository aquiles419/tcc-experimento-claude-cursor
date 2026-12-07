#!/usr/bin/env bash
# Uso: scripts/medir.sh <pasta-da-execucao>   (ex.: t1-claude-r1 ou execucoes/t1-claude-r1)
# Roda testes ocultos + métricas no container "medidor" (nunca no host), salva as saídas brutas
# em resultados/brutos/<pasta>/rodadaN/ e acrescenta uma linha em resultados/execucoes.csv.
# Pode ser repetido (rodadas de correção): cada chamada cria uma rodada nova.
source "$(dirname "$0")/lib/comum.sh"
requer_comandos
[[ $# -eq 1 ]] || morrer "uso: $0 <pasta-da-execucao>"
resolver_pasta "$1"

[[ -z "$(meta_get finalizado_em)" ]] || morrer "$PASTA já foi finalizada (container removido e .git arquivado); não pode mais ser medida"

OCULTOS="$RAIZ/testes-ocultos/$TAREFA"
[[ -d "$OCULTOS" ]] || morrer "testes ocultos não encontrados: $OCULTOS"
if ! find "$OCULTOS" -type f ! -name .gitkeep ! -name total.txt | grep -q .; then
  morrer "testes-ocultos/$TAREFA/ está vazio"
fi
TOTAL_TXT="$(tr -d '[:space:]' < "$OCULTOS/total.txt" 2>/dev/null || true)"
[[ "$TOTAL_TXT" =~ ^[1-9][0-9]*$ ]] || morrer "testes-ocultos/$TAREFA/total.txt é obrigatório e deve conter o nº de testes (inteiro > 0)"
if container_existe "$CONTAINER" && [[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER")" == true ]]; then
  morrer "o container do agente ($CONTAINER) está rodando; aguarde terminar"
fi

N_ROD=$(( $(numero_rodadas) + 1 ))
SAIDA="$DIR_BRUTOS/rodada$N_ROD"
mkdir -p "$SAIDA"
info "medindo $PASTA — rodada $N_ROD"

set +e
EXEC_DIR="$DIR_EXEC" OCULTOS_DIR="$OCULTOS" SAIDA_DIR="$SAIDA" BASE_DIR="$RAIZ/base" \
  COMPOSE_IGNORE_ORPHANS=true docker compose -f "$RAIZ/docker-compose.medidor.yml" --project-directory "$RAIZ" \
  run --rm -T medidor bash /opt/medidor/medir-no-container.sh 2>&1 | tee "$SAIDA/medidor.log"
COD=${PIPESTATUS[0]}
set -e
[[ $COD -eq 0 && -s "$SAIDA/resumo.json" ]] || morrer "a medição falhou (código $COD). Veja $SAIDA/medidor.log"

# Segurança: nenhum teste oculto pode ter ficado na pasta da execução.
while IFS= read -r rel; do
  [[ -z "$rel" ]] && continue
  if [[ -f "$DIR_EXEC/test/$rel" ]] && cmp -s "$OCULTOS/$rel" "$DIR_EXEC/test/$rel"; then
    rm -f "$DIR_EXEC/test/$rel"
    morrer "teste oculto test/$rel ainda estava na pasta da execução (removido agora). Verifique!"
  fi
done < "$SAIDA/ocultos-lista.txt"

cp "$SAIDA/piso-base.json" "$RAIZ/resultados/piso-base.json"

# ----- linha do CSV -----
CABECALHO='data,tarefa,ferramenta,execucao,versao_cli,testes_total,testes_ok,pct_testes,bootstrap_fallback,complex_max,complex_media,sonarjs_issues,semgrep_critical,semgrep_high,semgrep_medium,semgrep_low,semgrep_secrets,semgrep_jwt,semgrep_nest_segredos,audit_critical,audit_high,audit_moderate,audit_low,audit_novas,modelo,interacoes,observacoes'
mkdir -p "$(dirname "$CSV")"
[[ -s "$CSV" ]] || echo "$CABECALHO" > "$CSV"
[[ "$(head -n1 "$CSV")" == "$CABECALHO" ]] || morrer "o cabeçalho de $CSV não corresponde às colunas atuais; ajuste o arquivo antes de medir"

# modelo: Claude -> o que a sessão reportou (na última interação); Cursor -> o solicitado
# (o JSON do Cursor não informa o modelo). interacoes: correções feitas antes desta medição.
INTERACOES="$(meta_get correcoes)"; INTERACOES="${INTERACOES:-0}"
if [[ "$FERRAMENTA" == claude ]]; then
  MODELO_CSV=""
  [[ "$INTERACOES" -gt 0 ]] && MODELO_CSV="$(meta_get "correcao${INTERACOES}_modelo_reportado")"
  [[ -n "$MODELO_CSV" ]] || MODELO_CSV="$(meta_get modelo_reportado)"
  if [[ -z "$MODELO_CSV" ]]; then
    MODELO_CSV="$(meta_get modelo_solicitado)"
    echo "AVISO: a sessão do Claude não reportou o modelo; usando o solicitado ($MODELO_CSV)" >&2
  fi
else
  MODELO_CSV="$(meta_get modelo_solicitado)"
fi

ROTULO="r$N_EXEC"; [[ $N_ROD -gt 1 ]] && ROTULO="r$N_EXEC-rodada$N_ROD"
LINHA="$(jq -r \
  --arg data "$(agora)" --arg tarefa "$TAREFA" --arg ferr "$FERRAMENTA" \
  --arg exec "$ROTULO" --arg versao "$(meta_get versao_cli)" \
  --arg modelo "$MODELO_CSV" --argjson interacoes "$INTERACOES" '
  def v(x): if x == null then "" else x end;
  [ $data, $tarefa, $ferr, $exec, $versao,
    v(.testes_total), v(.testes_ok), v(.pct_testes), v(.bootstrap_fallback),
    v(.complex_max), v(.complex_media), v(.sonarjs_issues),
    v(.semgrep_critical), v(.semgrep_high), v(.semgrep_medium), v(.semgrep_low),
    v(.semgrep_secrets), v(.semgrep_jwt), v(.semgrep_nest_segredos),
    v(.audit_critical), v(.audit_high), v(.audit_moderate), v(.audit_low), v(.audit_novas),
    $modelo, $interacoes, "" ] | @csv' "$SAIDA/resumo.json")"
echo "$LINHA" >> "$CSV"
printf '%s\n' "$LINHA" > "$SAIDA/linha-csv.txt"

meta_set "medicao${N_ROD}_data" "$(agora)"
meta_set medicoes "$N_ROD"

jq -r '.avisos[]? | "AVISO: " + .' "$SAIDA/resumo.json" >&2
info "testes: $(jq -r '"\(.testes_ok // "?")/\(.testes_total // "?") (\(.pct_testes // "?")%)"' "$SAIDA/resumo.json")"
info "linha acrescentada em resultados/execucoes.csv:"
echo "$LINHA"
