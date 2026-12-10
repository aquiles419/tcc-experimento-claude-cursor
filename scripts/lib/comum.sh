# Funções compartilhadas pelos scripts do experimento. Use com: source "$(dirname "$0")/lib/comum.sh"
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
EXECUCOES="$RAIZ/execucoes"
BRUTOS="$RAIZ/resultados/brutos"
BASE_BUNDLE="$RAIZ/base.bundle"
CSV="$RAIZ/resultados/execucoes.csv"

VERSAO_CLAUDE_ESPERADA="2.1.337"
VERSAO_CURSOR_ESPERADA="2026.12.04-3564be9"

MAX_CORRECOES=3

PROMPT_CORRECAO_CABECALHO='Os testes de aceitação falharam com a saída abaixo. Corrija a implementação sem alterar a pasta test/.'

morrer() { echo "ERRO: $*" >&2; exit 1; }
info()   { echo ">> $*" >&2; }
agora()  { date '+%Y-%m-%dT%H:%M:%S%z'; }

requer_comandos() {
  local c
  for c in docker jq rsync git; do
    command -v "$c" >/dev/null || morrer "comando '$c' não encontrado no host"
  done
}

# Lê uma variável do .env sem executar o arquivo (aceita aspas simples/duplas).
env_get() {
  local chave="$1" linha
  [[ -f "$RAIZ/.env" ]] || morrer "crie $RAIZ/.env a partir do .env.example"
  linha="$(grep -E "^[[:space:]]*${chave}=" "$RAIZ/.env" | tail -1 || true)"
  linha="${linha#*=}"
  linha="${linha%$'\r'}"
  linha="${linha#\"}"; linha="${linha%\"}"
  linha="${linha#\'}"; linha="${linha%\'}"
  printf '%s' "$linha"
}

# Aceita "t1-claude-r1", "execucoes/t1-claude-r1" ou caminho absoluto.
resolver_pasta() {
  local arg="${1%/}"
  PASTA="$(basename "$arg")"
  DIR_EXEC="$EXECUCOES/$PASTA"
  DIR_BRUTOS="$BRUTOS/$PASTA"
  META_BRUTOS="$DIR_BRUTOS/meta.txt"
  META_EXEC="$DIR_EXEC/meta.txt"
  CONTAINER="exec-$PASTA"
  [[ -d "$DIR_EXEC" ]]   || morrer "pasta de execução não encontrada: $DIR_EXEC"
  [[ -f "$META_BRUTOS" ]] || morrer "meta.txt não encontrado em $DIR_BRUTOS"
  TAREFA="$(meta_get tarefa)"
  FERRAMENTA="$(meta_get ferramenta)"
  N_EXEC="$(meta_get execucao)"
  CLI="$(cli_da_ferramenta "$FERRAMENTA")"
}

# Ferramenta (rótulo do experimento) -> CLI/serviço do compose que a executa.
# "cursor-grok" é o braço complementar: MESMA imagem e MESMO binário do Cursor, só o --model muda.
cli_da_ferramenta() {
  case "$1" in
    claude)             echo claude ;;
    cursor|cursor-grok) echo cursor ;;
    *) morrer "ferramenta desconhecida: '$1'" ;;
  esac
}

# meta.txt: fonte da verdade em resultados/brutos/<pasta>/meta.txt,
# espelhado em execucoes/<pasta>/meta.txt (como pedido) a cada alteração.
meta_get() {
  local v
  v="$(grep -E "^$1=" "$META_BRUTOS" | tail -1 || true)"
  printf '%s' "${v#*=}"
}

meta_set() {
  local chave="$1" valor="$2" tmp
  tmp="$(mktemp)"
  if [[ -f "$META_BRUTOS" ]]; then
    grep -vE "^${chave}=" "$META_BRUTOS" > "$tmp" || true
  fi
  printf '%s=%s\n' "$chave" "$valor" >> "$tmp"
  mv "$tmp" "$META_BRUTOS"
  if [[ -d "$DIR_EXEC" ]]; then cp "$META_BRUTOS" "$META_EXEC"; fi
}

container_existe() { docker container inspect "$1" >/dev/null 2>&1; }

# Compose dos agentes: só a pasta da execução é montada.
compose_agente() {
  COMPOSE_IGNORE_ORPHANS=true EXEC_DIR="$DIR_EXEC" docker compose -f "$RAIZ/docker-compose.yml" --project-directory "$RAIZ" "$@"
}

modelo_da_ferramenta() {
  local m
  case "$1" in
    claude) m="$(env_get MODELO_CLAUDE)" ;;
    cursor) m="$(env_get MODELO_CURSOR)" ;;
    cursor-grok) m="$(env_get MODELO_CURSOR_GROK)" ;;
  esac
  [[ -n "$m" ]] || morrer "defina MODELO_$(echo "$1" | tr a-z- A-Z_) no .env (modelo fixo é obrigatório)"
  printf '%s' "$m"
}

versao_cli() {
  case "$CLI" in
    claude) docker exec "$CONTAINER" claude --version ;;
    cursor) docker exec "$CONTAINER" agent --version ;;
  esac
}

conferir_versao() {
  local v="$1" esperada
  case "$CLI" in
    claude) esperada="$VERSAO_CLAUDE_ESPERADA" ;;
    cursor) esperada="$VERSAO_CURSOR_ESPERADA" ;;
  esac
  [[ "$v" == "$esperada"* ]] || morrer "versão da CLI inesperada: '$v' (esperada $esperada). Imagem alterada?"
}

# Roda o agente em headless dentro do container nomeado.
#   $1 = prompt; $2 = id da sessão a retomar (vazio = nova); $3 = rótulo do log (sessao-0, sessao-1...)
# Saídas: $DIR_BRUTOS/<rótulo>.json e .stderr.log; define AG_CODIGO, AG_INICIO, AG_FIM, AG_DURACAO.
rodar_agente() {
  local prompt="$1" retomar="$2" rotulo="$3" modelo timeout_s ini fim
  modelo="$(modelo_da_ferramenta "$FERRAMENTA")"
  timeout_s="$(env_get TIMEOUT_AGENTE)"; timeout_s="${timeout_s:-3600}"
  local -a cmd
  case "$CLI" in
    claude)
      cmd=(claude -p "$prompt" --output-format json --dangerously-skip-permissions --model "$modelo")
      local esforco; esforco="$(env_get ESFORCO_CLAUDE)"
      if [[ -n "$esforco" ]]; then cmd+=(--effort "$esforco"); fi
      if [[ -n "$retomar" ]]; then cmd+=(--resume "$retomar"); else cmd+=(--session-id "$SESSAO_NOVA"); fi
      ;;
    cursor)
      cmd=(agent -p "$prompt" --output-format json --force --trust --sandbox disabled --model "$modelo" --workspace /workspace)
      if [[ -n "$retomar" ]]; then cmd+=(--resume "$retomar"); fi
      ;;
  esac
  ini="$(date +%s)"; AG_INICIO="$(agora)"
  set +e
  docker exec -w /workspace "$CONTAINER" timeout --kill-after=30 "$timeout_s" "${cmd[@]}" \
    > "$DIR_BRUTOS/$rotulo.json" 2> "$DIR_BRUTOS/$rotulo.stderr.log" < /dev/null
  AG_CODIGO=$?
  set -e
  fim="$(date +%s)"; AG_FIM="$(agora)"; AG_DURACAO=$(( fim - ini ))
  [[ $AG_CODIGO -eq 124 ]] && info "atingiu o TIMEOUT_AGENTE (${timeout_s}s)"
  return 0
}

# Extrai o id da sessão do JSON de saída (campo varia entre as CLIs).
sessao_do_json() {
  jq -r '(.session_id // .sessionId // .chat_id // .chatId // empty)' "$1" 2>/dev/null | head -1
}

# Modelo(s) informados pela própria CLI no JSON de saída, quando houver.
modelo_do_json() {
  jq -r '[ (.modelUsage // {} | keys[]), (.model // empty) ] | unique | join("+")' "$1" 2>/dev/null || true
}

# Copia o estado da ferramenta (transcripts/chats) do container para os brutos.
copiar_estado() {
  local origem destino="$DIR_BRUTOS/estado-ferramenta"
  case "$CLI" in
    claude) origem=/home/node/.claude ;;
    cursor) origem=/home/node/.cursor ;;
  esac
  rm -rf "$destino"; mkdir -p "$destino"
  docker cp "$CONTAINER:$origem" "$destino/" >/dev/null 2>&1 || info "não foi possível copiar $origem"
  if [[ "$CLI" == cursor && -d "$destino/.cursor/plugins" ]]; then
    # guarda só a lista (os pacotes dos plugins ocupam dezenas de MB)
    ( cd "$destino/.cursor/plugins" && find . -maxdepth 3 -mindepth 3 -path './cache/*' | sort ) > "$destino/plugins-lista.txt"
    rm -rf "$destino/.cursor/plugins" "$destino/.cursor/statsig-cache.json"
  fi
  [[ "$CLI" == cursor ]] && sanitizar_estado_cursor "$destino"
  return 0
}

# Remove do estado copiado do Cursor os dados da conta (e-mail, nome, ids), que o CLI grava em
# cli-config.json -> authInfo. Depois confere que o e-mail não sobrou em nenhum outro arquivo.
sanitizar_estado_cursor() {
  local cfg="$1/.cursor/cli-config.json" email
  [[ -f "$cfg" ]] || return 0
  email="$(jq -r '.authInfo.email // empty' "$cfg" 2>/dev/null || true)"
  jq 'del(.authInfo)' "$cfg" > "$cfg.tmp" && mv "$cfg.tmp" "$cfg"
  if [[ -n "$email" ]] && grep -rlF -- "$email" "$1" >/dev/null 2>&1; then
    info "ATENÇÃO: o e-mail da conta Cursor ainda aparece em: $(grep -rlF -- "$email" "$1" | tr '\n' ' ')"
  fi
}

# A base é versionada como arquivos normais em base/ + o histórico git em base.bundle.
# Cada execução recebe um .git reconstruído do bundle; se base/ divergir do commit, recusa.
preparar_git_execucao() {
  local tmp
  [[ -f "$BASE_BUNDLE" ]] || morrer "base.bundle não encontrado em $BASE_BUNDLE"
  [[ ! -e "$DIR_EXEC/.git" ]] || morrer "$DIR_EXEC/.git já existe"
  tmp="$(mktemp -d -p "$RAIZ" .vazio-XXXXXX)"
  git clone -q --no-checkout "$BASE_BUNDLE" "$tmp/repo" || { rm -rf "${tmp:?}"; morrer "falha ao clonar $BASE_BUNDLE"; }
  mv "$tmp/repo/.git" "$DIR_EXEC/.git"
  rm -rf "${tmp:?}"
  git -C "$DIR_EXEC" remote remove origin
  git -C "$DIR_EXEC" reset -q
  if [[ -n "$(git -C "$DIR_EXEC" status --porcelain)" ]]; then
    git -C "$DIR_EXEC" status --short >&2
    morrer "base/ difere do commit em base.bundle (veja acima). Corrija base/ ou regenere o bundle."
  fi
}

# Ao finalizar: guarda o .git da execução (commits que o agente tenha feito) como um único arquivo
# nos brutos e remove o .git, para o código da execução entrar no repositório como arquivos normais.
arquivar_git_execucao() {
  local bundle="$DIR_BRUTOS/execucao-git.bundle"
  if [[ ! -d "$DIR_EXEC/.git" ]]; then info "sem .git em $DIR_EXEC (já arquivado?)"; return 0; fi
  git -C "$DIR_EXEC" bundle create "$bundle" --all >/dev/null 2>&1 || morrer "falha ao criar $bundle"
  git -C "$DIR_EXEC" bundle verify "$bundle" >/dev/null 2>&1 || morrer "bundle inválido: $bundle"
  rm -rf "${DIR_EXEC:?}/.git"
  meta_set git_arquivado_em "$(agora)"
  info "histórico git da execução arquivado em ${bundle#"$RAIZ"/}"
}

# Plugins sincronizados da CONTA Cursor (marketplace) entram no contexto do agente.
# O experimento exige nenhum: registra no meta e avisa.
checar_plugins_conta() {
  [[ "$CLI" == cursor ]] || return 0
  local lista
  lista="$(docker exec "$CONTAINER" bash -c 'cd ~/.cursor/plugins/cache 2>/dev/null && ls -d */* 2>/dev/null | tr "\n" " "' || true)"
  lista="${lista% }"
  meta_set "${1:-}plugins_conta_cursor" "${lista:-nenhum}"
  if [[ -n "$lista" ]]; then
    info "ATENÇÃO: o Cursor carregou plugins da sua conta ($lista). Eles entram no contexto do agente."
    info "         O bloqueio da imagem (~/.cursor/plugins somente leitura) falhou? Esta execução fica registrada no meta.txt."
  fi
}

numero_rodadas() {
  local n=0
  while [[ -d "$DIR_BRUTOS/rodada$((n + 1))" ]]; do n=$((n + 1)); done
  echo "$n"
}
