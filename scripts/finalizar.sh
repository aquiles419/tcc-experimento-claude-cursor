#!/usr/bin/env bash
# Uso: scripts/finalizar.sh <pasta-da-execucao>
# Copia o estado final da ferramenta (transcripts) para os brutos, remove o container nomeado e
# arquiva o .git da execução em resultados/brutos/<pasta>/execucao-git.bundle (depois disso a
# execução não pode mais ser medida nem corrigida).
source "$(dirname "$0")/lib/comum.sh"
requer_comandos
[[ $# -eq 1 ]] || morrer "uso: $0 <pasta-da-execucao>"
resolver_pasta "$1"
container_existe "$CONTAINER" || morrer "container $CONTAINER não existe"
copiar_estado
docker rm -f "$CONTAINER" >/dev/null
arquivar_git_execucao
meta_set finalizado_em "$(agora)"
info "container $CONTAINER removido. Pasta e brutos preservados."
