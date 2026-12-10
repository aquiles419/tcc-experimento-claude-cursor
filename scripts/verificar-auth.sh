#!/usr/bin/env bash
# Uso: scripts/verificar-auth.sh [--modelos]
# Confere, em containers descartáveis (pasta vazia montada), se os tokens do .env funcionam
# e se as versões das CLIs são as fixadas. Com --modelos, lista os modelos do Cursor.
# Se MODELO_CURSOR_GROK estiver no .env, testa também o braço cursor-grok (chamada + --resume).
source "$(dirname "$0")/lib/comum.sh"
requer_comandos
set +e  # verificação: continua mesmo se uma ferramenta falhar
VAZIO="$(mktemp -d -p "$RAIZ" .vazio-XXXXXX)"; trap 'rmdir "$VAZIO" 2>/dev/null || true' EXIT
dc() { COMPOSE_IGNORE_ORPHANS=true EXEC_DIR="$VAZIO" docker compose -f "$RAIZ/docker-compose.yml" --project-directory "$RAIZ" run --rm -T "$@"; }

echo "== Claude Code"
dc claude claude --version
MC="$(env_get MODELO_CLAUDE)"; EC="$(env_get ESFORCO_CLAUDE)"
ARGS_C=(); [[ -n "$MC" ]] && ARGS_C+=(--model "$MC"); [[ -n "$EC" ]] && ARGS_C+=(--effort "$EC")
echo "-- chamada headless (modelo: ${MC:-padrão}, esforço: ${EC:-padrão})"
dc claude claude -p "Responda apenas com a palavra: ok" --output-format json "${ARGS_C[@]}" \
  | jq '{is_error, result, session_id, modelos_usados: (.modelUsage // {} | keys)}'

echo "== Cursor CLI"
dc cursor agent --version
MU="$(env_get MODELO_CURSOR)"
ARGS_U=(); [[ -n "$MU" ]] && ARGS_U+=(--model "$MU")
echo "-- chamada headless (modelo: ${MU:-padrão})"
dc cursor bash -c 'agent -p "Responda apenas com a palavra: ok" --output-format json --trust "$@" | python3 -c "import json,sys; d=json.load(sys.stdin); print({k: d.get(k) for k in (\"is_error\", \"result\", \"session_id\")})";
  echo "plugins da conta sincronizados: $(cd ~/.cursor/plugins/cache 2>/dev/null && ls -d */* 2>/dev/null | tr "\n" " " || true)";
  echo "(esperado: nenhum — a imagem bloqueia ~/.cursor/plugins)"' _ "${ARGS_U[@]}"
dc cursor bash -c 'agent get-channel; ls ~/.cursor/grok-switch-opt-out.json'

MG="$(env_get MODELO_CURSOR_GROK)"
if [[ -n "$MG" ]]; then
  # Braço complementar: mesma imagem/binário do Cursor, só o --model muda. Na mesma chamada do
  # container: headless "ok", retomada da sessão (--resume, usada pelo corrigir.sh) e, DEPOIS,
  # nova conferência de versão/canal/opt-out (escolher um modelo Grok não pode trocar o CLI).
  echo "== Cursor CLI + Grok (cursor-grok)"
  echo "-- chamadas headless (modelo: $MG)"
  dc cursor bash -c '
    resumo() { python3 -c "import json,sys; d=json.load(sys.stdin); print({k: d.get(k) for k in (\"is_error\", \"result\", \"session_id\")})"; }
    s1="$(agent -p "Responda apenas com a palavra: ok" --output-format json --trust --model "$1")"
    echo "1a chamada: $(printf "%s" "$s1" | resumo)"
    sid="$(printf "%s" "$s1" | python3 -c "import json,sys; print(json.load(sys.stdin).get(\"session_id\") or \"\")")"
    if [[ -n "$sid" ]]; then
      s2="$(agent -p "Repita a palavra que você respondeu antes, só ela." --output-format json --trust --model "$1" --resume "$sid")"
      echo "retomada (--resume): $(printf "%s" "$s2" | resumo)"
    else
      echo "ERRO: sem session_id na 1a chamada; --resume não testado"
    fi
    echo "depois das chamadas: versão $(agent --version), canal $(agent get-channel), opt-out $(ls ~/.cursor/grok-switch-opt-out.json 2>/dev/null || echo AUSENTE)"
    echo "plugins da conta sincronizados: $(cd ~/.cursor/plugins/cache 2>/dev/null && ls -d */* 2>/dev/null | tr "\n" " " || true)"
    echo "(esperado: versão '"$VERSAO_CURSOR_ESPERADA"', canal static, opt-out presente, plugins: nenhum)"' _ "$MG"
else
  echo "== Cursor CLI + Grok: MODELO_CURSOR_GROK vazio no .env (bloco pulado)"
fi

if [[ "${1:-}" == "--modelos" ]]; then
  echo "== Modelos disponíveis no Cursor (agent models)"
  dc cursor agent models
fi
