# Imagem do agente Cursor CLI — versão FIXA (pacote local verificado por SHA-256),
# sem configuração global, sem atualização automática e sem troca para o Grok CLI.
FROM node:24-bookworm-slim

ARG CURSOR_VERSION=2026.12.04-3564be9
ARG CURSOR_SHA256=49a6a2d2c1aa87ad1156d1e639bdefc679c698e90191f7ef591803824063bc68

RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssl ca-certificates curl python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

# Pacote baixado uma única vez de
#   https://downloads.cursor.com/lab/${CURSOR_VERSION}/linux/x64/agent-cli-package.tar.gz
# e guardado em docker/cursor/vendor/. A build falha se o hash não bater.
COPY vendor/cursor-agent-${CURSOR_VERSION}-linux-x64.tar.gz /tmp/cursor-agent.tar.gz
RUN echo "${CURSOR_SHA256}  /tmp/cursor-agent.tar.gz" | sha256sum -c - \
 && mkdir -p "/opt/cursor-agent/${CURSOR_VERSION}" \
 && tar --strip-components=1 -xzf /tmp/cursor-agent.tar.gz -C "/opt/cursor-agent/${CURSOR_VERSION}" \
 && rm /tmp/cursor-agent.tar.gz \
 && ln -s "/opt/cursor-agent/${CURSOR_VERSION}/cursor-agent" /usr/local/bin/agent \
 && ln -s "/opt/cursor-agent/${CURSOR_VERSION}/cursor-agent" /usr/local/bin/cursor-agent

ENV NPM_CONFIG_UPDATE_NOTIFIER=false

USER node
# 1) canal "static": o próprio CLI desativa checagem/instalação de atualizações;
# 2) opt-out explícito da troca do comando `agent` para o Grok CLI;
# 3) binário em /opt, de root: o usuário "node" não consegue substituí-lo.
# Nenhuma rule, AGENTS.md ou configuração de comportamento.
RUN git config --global user.name "agente" \
 && git config --global user.email "agente@experimento.local" \
 && git config --global init.defaultBranch main \
 && mkdir -p /home/node/.cursor \
 && agent set-channel static \
 && printf '{\n  "schema": 1,\n  "optedOutAt": "2026-12-06T00:00:00.000Z"\n}\n' > /home/node/.cursor/grok-switch-opt-out.json

# 4) Plugins sincronizados da CONTA Cursor ficam bloqueados só neste container:
#    ~/.cursor/plugins pertence a root e é somente leitura, então o CLI não consegue
#    baixá-los e eles não entram no contexto do agente. A conta não é alterada.
#    As skills embutidas do próprio CLI (~/.cursor/skills-cursor) continuam: são padrão da ferramenta.
USER root
RUN mkdir -p /home/node/.cursor/plugins \
 && chown root:root /home/node/.cursor/plugins \
 && chmod 555 /home/node/.cursor/plugins
USER node

WORKDIR /workspace
CMD ["sleep", "infinity"]
