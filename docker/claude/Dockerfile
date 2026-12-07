# Imagem do agente Claude Code — versão FIXA, sem configuração global.
FROM node:24-bookworm-slim

ARG CLAUDE_CODE_VERSION=2.1.337

# git, openssl (engines do Prisma) e toolchain para dependências nativas (ex.: bcrypt)
RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssl ca-certificates curl python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

# Instalado como root em /usr/local: o usuário "node" (que roda o agente) não consegue
# sobrescrever o binário. O npm verifica a integridade sha512 do pacote.
RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
 && npm cache clean --force

# Sem atualização automática; sem aviso de atualização do npm.
ENV DISABLE_AUTOUPDATER=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false

USER node
# Identidade git genérica (para o agente poder commitar). NENHUM CLAUDE.md, settings ou memória.
RUN git config --global user.name "agente" \
 && git config --global user.email "agente@experimento.local" \
 && git config --global init.defaultBranch main \
 && mkdir -p /home/node/.claude

WORKDIR /workspace
CMD ["sleep", "infinity"]
