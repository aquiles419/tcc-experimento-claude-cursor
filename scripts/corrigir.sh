#!/usr/bin/env bash
# Uso: scripts/corrigir.sh <pasta-da-execucao>
# Retoma a MESMA sessão do agente, no MESMO container nomeado, em headless, com o prompt fixo
# de correção + resumo das falhas da última medição. Máximo de 3 correções por execução.
source "$(dirname "$0")/lib/comum.sh"
requer_comandos
[[ $# -eq 1 ]] || morrer "uso: $0 <pasta-da-execucao>"
resolver_pasta "$1"

K_FEITAS="$(meta_get correcoes)"; K_FEITAS="${K_FEITAS:-0}"
K=$(( K_FEITAS + 1 ))
[[ $K -le $MAX_CORRECOES ]] || morrer "limite de $MAX_CORRECOES correções atingido para $PASTA (recusado)"

N_ROD="$(numero_rodadas)"
[[ $N_ROD -ge 1 ]] || morrer "meça antes de corrigir: scripts/medir.sh $PASTA"
[[ $N_ROD -ge $K ]] || morrer "a última correção ainda não foi medida: rode scripts/medir.sh $PASTA"
RODADA="$DIR_BRUTOS/rodada$N_ROD"
TOTAL="$(jq -r '.testes_total // 0' "$RODADA/resumo.json")"
OK="$(jq -r '.testes_ok // 0' "$RODADA/resumo.json")"
if [[ "$TOTAL" -gt 0 && "$OK" -eq "$TOTAL" ]]; then morrer "todos os testes passaram na rodada $N_ROD: nada a corrigir"; fi
[[ -s "$RODADA/resumo-falhas.txt" ]] || morrer "resumo de falhas vazio em $RODADA (veja jest.log)"

container_existe "$CONTAINER" || morrer "container $CONTAINER não existe (execução finalizada?)"
SESSAO="$(cat "$DIR_BRUTOS/sessao.id" 2>/dev/null || true)"
[[ -n "$SESSAO" ]] || morrer "id da sessão ausente em $DIR_BRUTOS/sessao.id"

PROMPT="$PROMPT_CORRECAO_CABECALHO"$'\n\n'"$(cat "$RODADA/resumo-falhas.txt")"
printf '%s\n' "$PROMPT" > "$DIR_BRUTOS/prompt-correcao-$K.txt"

info "correção $K/$MAX_CORRECOES de $PASTA (sessão $SESSAO, falhas da rodada $N_ROD)"
docker start "$CONTAINER" >/dev/null
VERSAO="$(versao_cli)"; conferir_versao "$VERSAO"
rodar_agente "$PROMPT" "$SESSAO" "sessao-$K"
meta_set "correcao${K}_rodada_base" "$N_ROD"
meta_set "correcao${K}_inicio" "$AG_INICIO"
meta_set "correcao${K}_fim" "$AG_FIM"
meta_set "correcao${K}_duracao_s" "$AG_DURACAO"
meta_set "correcao${K}_codigo_saida" "$AG_CODIGO"
meta_set "correcao${K}_modelo_reportado" "$(modelo_do_json "$DIR_BRUTOS/sessao-$K.json")"
meta_set correcoes "$K"

NOVA="$(sessao_do_json "$DIR_BRUTOS/sessao-$K.json")"
if [[ -n "$NOVA" && "$NOVA" != "$SESSAO" ]]; then
  info "a CLI devolveu um novo id de sessão: $NOVA (registrado)"
  printf '%s\n' "$NOVA" > "$DIR_BRUTOS/sessao.id"
  meta_set "correcao${K}_sessao" "$NOVA"
fi

checar_plugins_conta "correcao${K}_"
copiar_estado
docker stop "$CONTAINER" >/dev/null
info "concluído: código $AG_CODIGO, ${AG_DURACAO}s. Próximo: scripts/medir.sh $PASTA"
