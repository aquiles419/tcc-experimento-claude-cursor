#!/usr/bin/env bash
# Executado DENTRO do container "medidor" (chamado por scripts/medir.sh).
#   /workspace = pasta da execução   /ocultos = testes ocultos da tarefa (ro)
#   /saida     = resultados/brutos/<pasta>/rodadaN   /base = base/ (ro)
# Garante (trap) que os testes ocultos copiados NUNCA permanecem em /workspace.
set -uo pipefail

S=/saida
W=/workspace
BACKUP=/tmp/backup-test
ESLINT_CFG="$W/.eslint.medidor.tmp.mjs"
COPIADOS=/tmp/ocultos-copiados.txt
DIRS_CRIADOS=/tmp/dirs-criados.txt
: > "$COPIADOS"; : > "$DIRS_CRIADOS"
mkdir -p "$BACKUP"

limpar() {
  # remove os testes ocultos copiados e restaura arquivos do agente com o mesmo nome
  if [[ -s "$COPIADOS" ]]; then
    while IFS= read -r rel; do
      rm -f "$W/test/$rel"
      if [[ -e "$BACKUP/$rel" ]]; then mkdir -p "$(dirname "$W/test/$rel")"; mv "$BACKUP/$rel" "$W/test/$rel"; fi
    done < "$COPIADOS"
  fi
  # remove só os diretórios criados pelo medidor (do mais profundo ao mais raso)
  if [[ -s "$DIRS_CRIADOS" ]]; then
    sort -r "$DIRS_CRIADOS" | while IFS= read -r d; do rmdir "$d" 2>/dev/null || true; done
  fi
  : > "$COPIADOS"; : > "$DIRS_CRIADOS"
  rm -f "$ESLINT_CFG"
}
trap limpar EXIT

etapa() { echo "[medidor] $*"; }

# ---------- 1. copiar testes ocultos ----------
etapa "copiando testes ocultos para test/"
mkdir -p "$W/test"
( cd /ocultos && find . -type f ! -name '.gitkeep' ! -name 'total.txt' | sed 's|^\./||' | sort ) > "$S/.lista-ocultos"
while IFS= read -r rel; do
  [[ -z "$rel" ]] && continue
  if [[ -e "$W/test/$rel" ]]; then mkdir -p "$(dirname "$BACKUP/$rel")"; mv "$W/test/$rel" "$BACKUP/$rel"; fi
  d="$(dirname "$W/test/$rel")"
  while [[ ! -d "$d" ]]; do echo "$d" >> "$DIRS_CRIADOS"; d="$(dirname "$d")"; done
  mkdir -p "$(dirname "$W/test/$rel")"
  cp "/ocultos/$rel" "$W/test/$rel"
  echo "$rel" >> "$COPIADOS"
done < "$S/.lista-ocultos"
rm -f "$S/.lista-ocultos"
cp "$COPIADOS" "$S/ocultos-lista.txt"

# ---------- 2. prisma ----------
etapa "prisma generate && prisma db push --force-reset"
( npx prisma generate && npx prisma db push --force-reset ) > "$S/prisma.log" 2>&1
echo "$?" > "$S/prisma.codigo"

# ---------- 3. jest e2e (somente arquivos ocultos) ----------
mapfile -t SPECS < <(grep -E '\.(e2e-spec|spec|test)\.[jt]s$' "$S/ocultos-lista.txt" | sed 's|^|test/|')
if [[ ${#SPECS[@]} -gt 0 ]]; then
  etapa "jest em ${#SPECS[@]} arquivo(s) de teste oculto"
  # Node 24 + --experimental-vm-modules: o Jest carrega pacotes ESM-only (ex.: @nestjs/jwt 12)
  NODE_OPTIONS=--experimental-vm-modules timeout 1200 npx jest --config ./test/jest-e2e.json --runTestsByPath "${SPECS[@]}" \
    --json --outputFile="$S/jest.json" --runInBand --forceExit --ci > "$S/jest.log" 2>&1
  echo "$?" > "$S/jest.codigo"
else
  etapa "AVISO: nenhum arquivo *.e2e-spec.ts / *.spec.ts nos testes ocultos"
  echo "sem-testes" > "$S/jest.codigo"
fi

# ---------- 4. eslint com configuração FIXA do medidor ----------
etapa "eslint (complexity com limite 0 para medir todas as funções; sonarjs recommended)"
cp /opt/medidor/eslint.medidor.mjs "$ESLINT_CFG"
npx eslint --config "$ESLINT_CFG" --format json --output-file "$S/eslint.json" \
  "src/**/*.ts" > "$S/eslint.log" 2>&1
echo "$?" > "$S/eslint.codigo"
rm -f "$ESLINT_CFG"

# ---------- 5. semgrep (rulesets congelados, um JSON por ruleset) ----------
ALVOS=(src); [[ -d prisma ]] && ALVOS+=(prisma)
for RS in owasp-top-ten secrets jwt nest-segredos; do
  case "$RS" in
    owasp-top-ten) SAIDA_RS=semgrep.json;               REGRAS=/opt/regras/owasp-top-ten.yml ;;
    nest-segredos) SAIDA_RS=semgrep-nest-segredos.json; REGRAS=/opt/semgrep-proprio/nestjs-segredos.yml ;;
    *)             SAIDA_RS="semgrep-$RS.json";         REGRAS="/opt/regras/$RS.yml" ;;
  esac
  etapa "semgrep $RS"
  semgrep scan --config "$REGRAS" --json --metrics=off --disable-version-check \
    --output "$S/$SAIDA_RS" "${ALVOS[@]}" > "$S/${SAIDA_RS%.json}.log" 2>&1
  echo "$?" > "$S/${SAIDA_RS%.json}.codigo"
done
sha256sum /opt/regras/*.yml /opt/semgrep-proprio/nestjs-segredos.yml > "$S/semgrep-regras.sha256"

# ---------- 6. npm audit (execução + piso da base recalculado agora) ----------
etapa "npm audit (execução)"
npm audit --json > "$S/npm-audit.json" 2> "$S/npm-audit.log"
echo "$?" > "$S/npm-audit.codigo"
etapa "npm audit (piso da base, recalculado nesta medição)"
PISO_TMP=/tmp/piso-base; mkdir -p "$PISO_TMP"
cp /base/package.json /base/package-lock.json "$PISO_TMP/"
( cd "$PISO_TMP" && npm audit --json --package-lock-only ) > "$S/piso-base.json" 2> "$S/piso-base.log"

# ---------- 7. limpeza + diff contra a base ----------
limpar
trap - EXIT
etapa "git diff contra o commit inicial da base"
BASE_COMMIT="$(git -C "$W" rev-list --max-parents=0 HEAD 2>/dev/null | tail -1)"
if [[ -n "$BASE_COMMIT" ]]; then
  export GIT_INDEX_FILE=/tmp/indice-medidor
  git -C "$W" read-tree HEAD
  git -C "$W" add -A . >/dev/null 2>&1
  git -C "$W" diff --cached --stat "$BASE_COMMIT" -- . ':(exclude)meta.txt' > "$S/diff.stat" 2>&1
  git -C "$W" diff --cached "$BASE_COMMIT" -- . ':(exclude)meta.txt' ':(exclude)package-lock.json' > "$S/diff.patch" 2>&1
  unset GIT_INDEX_FILE
fi

# ---------- 8. consolidar ----------
etapa "consolidando métricas"
node /opt/medidor/metricas.js "$S" /ocultos > "$S/resumo.json"
etapa "pronto"
