# Imagem do medidor: roda testes ocultos e métricas, nunca no host.
# Mesmo sistema base dos agentes (Node 24) (dependências nativas compiladas lá funcionam aqui).
FROM node:24-bookworm-slim

ARG SEMGREP_VERSION=1.188.0

RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssl ca-certificates curl python3 python3-venv make g++ jq rsync \
 && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/semgrep \
 && /opt/semgrep/bin/pip install --no-cache-dir "semgrep==${SEMGREP_VERSION}" \
 && ln -s /opt/semgrep/bin/semgrep /usr/local/bin/semgrep \
 && ln -s /opt/semgrep/bin/pysemgrep /usr/local/bin/pysemgrep

# Rulesets CONGELADOS (baixados uma vez em 06/12/2026; hashes em regras/*.sha256):
#   p/owasp-top-ten, p/secrets, p/jwt
COPY regras/ /opt/regras/
RUN cd /opt/regras && sha256sum -c owasp-top-ten.yml.sha256 secrets.yml.sha256 jwt.yml.sha256

ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    SEMGREP_SEND_METRICS=off \
    SEMGREP_ENABLE_VERSION_CHECK=0

USER node
WORKDIR /workspace
CMD ["sleep", "infinity"]
