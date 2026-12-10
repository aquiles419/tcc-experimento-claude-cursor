#!/usr/bin/env bash
# Uso: scripts/nova-execucao.sh <tarefa> <ferramenta: claude|cursor|cursor-grok> <n>
# Cria execucoes/<tarefa>-<ferramenta>-r<n>/ a partir de base/, sobe o container nomeado
# exec-<tarefa>-<ferramenta>-r<n> (só essa pasta montada) e roda o prompt da tarefa em headless.
# "cursor-grok" (braço complementar) usa o serviço/imagem/binário do Cursor; só o --model muda.
source "$(dirname "$0")/lib/comum.sh"
requer_comandos

[[ $# -eq 3 ]] || morrer "uso: $0 <tarefa> <claude|cursor|cursor-grok> <n>"
TAREFA="$1"; FERRAMENTA="$2"; N_EXEC="$3"
[[ "$TAREFA" =~ ^t[0-9]+$ ]]          || morrer "tarefa inválida: '$TAREFA' (ex.: t1)"
[[ "$FERRAMENTA" =~ ^(claude|cursor|cursor-grok)$ ]] || morrer "ferramenta inválida: '$FERRAMENTA' (claude, cursor ou cursor-grok)"
[[ "$N_EXEC" =~ ^[0-9]+$ ]]           || morrer "n inválido: '$N_EXEC' (número)"
CLI="$(cli_da_ferramenta "$FERRAMENTA")"

PASTA="$TAREFA-$FERRAMENTA-r$N_EXEC"
DIR_EXEC="$EXECUCOES/$PASTA"
DIR_BRUTOS="$BRUTOS/$PASTA"
META_BRUTOS="$DIR_BRUTOS/meta.txt"
META_EXEC="$DIR_EXEC/meta.txt"
CONTAINER="exec-$PASTA"
PROMPT_ARQ="$RAIZ/tarefas/$TAREFA/prompt.md"

[[ -s "$PROMPT_ARQ" ]]      || morrer "prompt vazio ou inexistente: $PROMPT_ARQ"
[[ ! -e "$DIR_EXEC" ]]      || morrer "a pasta já existe: $DIR_EXEC (recusado)"
[[ ! -e "$DIR_BRUTOS" ]]    || morrer "já existem brutos para $PASTA em $DIR_BRUTOS (recusado)"
! container_existe "$CONTAINER" || morrer "o container $CONTAINER já existe (rode finalizar.sh antes)"
MODELO="$(modelo_da_ferramenta "$FERRAMENTA")"
PROMPT="$(cat "$PROMPT_ARQ")"

info "copiando base/ -> execucoes/$PASTA/"
mkdir -p "$EXECUCOES" "$DIR_BRUTOS"
rsync -a --exclude .git --exclude node_modules --exclude dist --exclude '*.db' --exclude '*.db-journal' "$RAIZ/base/" "$DIR_EXEC/"
preparar_git_execucao
cp "$PROMPT_ARQ" "$DIR_BRUTOS/prompt.md"

meta_set tarefa "$TAREFA"
meta_set ferramenta "$FERRAMENTA"
meta_set execucao "$N_EXEC"
meta_set pasta "$PASTA"
meta_set container "$CONTAINER"
meta_set base_commit "$(git -C "$DIR_EXEC" rev-parse --short HEAD)"
meta_set prompt_sha256 "$(sha256sum "$PROMPT_ARQ" | cut -d' ' -f1)"
meta_set modelo_solicitado "$MODELO"
if [[ "$FERRAMENTA" == claude ]]; then meta_set esforco_solicitado "$(env_get ESFORCO_CLAUDE)"; fi
meta_set criado_em "$(agora)"

info "subindo o container $CONTAINER (sem --rm, só $DIR_EXEC montado em /workspace)"
compose_agente run -d --name "$CONTAINER" "$CLI" >/dev/null
meta_set servico_compose "$CLI"
meta_set imagem "$(docker inspect -f '{{.Config.Image}}' "$CONTAINER")"
meta_set imagem_id "$(docker inspect -f '{{.Image}}' "$CONTAINER")"

VERSAO="$(versao_cli)"
conferir_versao "$VERSAO"
meta_set versao_cli "$VERSAO"
info "versão da CLI: $VERSAO"

info "npm install dentro do container do agente"
docker exec -w /workspace "$CONTAINER" npm install --no-audit --no-fund > "$DIR_BRUTOS/npm-install.log" 2>&1 \
  || { docker stop "$CONTAINER" >/dev/null; morrer "npm install falhou (veja $DIR_BRUTOS/npm-install.log)"; }

SESSAO_NOVA=""
if [[ "$FERRAMENTA" == claude ]]; then SESSAO_NOVA="$(cat /proc/sys/kernel/random/uuid)"; fi

info "rodando o prompt de $TAREFA em headless com $FERRAMENTA (modelo $MODELO)..."
meta_set inicio "$(agora)"
rodar_agente "$PROMPT" "" "sessao-0"
meta_set inicio "$AG_INICIO"
meta_set fim "$AG_FIM"
meta_set duracao_s "$AG_DURACAO"
meta_set codigo_saida "$AG_CODIGO"

SESSAO="$(sessao_do_json "$DIR_BRUTOS/sessao-0.json")"
[[ -n "$SESSAO" ]] || SESSAO="$SESSAO_NOVA"
[[ -n "$SESSAO" ]] || info "AVISO: id da sessão não encontrado no JSON (corrigir.sh não poderá retomar)"
printf '%s\n' "$SESSAO" > "$DIR_BRUTOS/sessao.id"
meta_set modelo_reportado "$(modelo_do_json "$DIR_BRUTOS/sessao-0.json")"
meta_set correcoes 0

checar_plugins_conta ""
copiar_estado
docker stop "$CONTAINER" >/dev/null

info "concluído: código de saída $AG_CODIGO, ${AG_DURACAO}s, sessão ${SESSAO:-?}"
info "log: $DIR_BRUTOS/sessao-0.json"
info "próximo passo: scripts/medir.sh $PASTA"
