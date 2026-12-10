# Experimento: Claude Code × Cursor CLI em tarefas NestJS

Ambiente para comparar o código backend gerado pelo **Claude Code** e pelo **Cursor CLI** em
5 tarefas NestJS, com **isolamento total entre execuções**: cada execução roda num container
próprio, que enxerga apenas a sua pasta, sem nenhuma configuração global das ferramentas, e
é medida por um container separado ("medidor") com testes que o agente nunca viu.

---

## 1. Estrutura

```
experimento/
├── docker/
│   ├── claude/Dockerfile          # Claude Code 2.1.337 (fixo)
│   ├── cursor/Dockerfile          # Cursor CLI 2026.12.04-3564be9 (fixo)
│   ├── cursor/vendor/             # pacote do Cursor CLI (fora do git) + SHA-256 (versionado)
│   └── medidor/Dockerfile         # Node 24 + semgrep 1.188.0 + rulesets congelados
│       └── regras/                # p/owasp-top-ten, p/secrets, p/jwt congelados + SHA-256
├── docker-compose.yml             # serviços "claude" e "cursor" (o braço cursor-grok usa o "cursor")
├── docker-compose.medidor.yml     # serviço "medidor" (separado de propósito)
├── .env.example                   # tokens + modelo fixo (inclusive MODELO_CURSOR_GROK) + timeout
├── base/                          # projeto NestJS mínimo (arquivos; sem .git)
├── base.bundle                    # histórico git da base (commit 58f61f7 "base inicial")
├── semgrep-proprio/               # ruleset próprio (segredos em NestJS) + 15 casos de validação
├── tarefas/tN/prompt.md           # prompts (você preenche)
├── testes-ocultos/tN/             # testes de aceitação (você preenche)
├── scripts/
│   ├── nova-execucao.sh           # cria a execução e roda o prompt em headless
│   ├── medir.sh                   # testes ocultos + métricas (no container medidor)
│   ├── corrigir.sh                # retoma a mesma sessão com as falhas (máx. 3)
│   ├── finalizar.sh               # remove o container e arquiva o .git da execução
│   ├── medir-piso.sh              # consulta o piso do npm audit da base
│   ├── verificar-auth.sh          # confere tokens, versões e lista modelos
│   └── lib/                       # funções comuns e scripts que rodam no medidor
├── execucoes/<tarefa>-<ferramenta>-r<n>/   # ÚNICA pasta montada no container do agente
└── resultados/
    ├── execucoes.csv              # uma linha por medição
    ├── piso-base.json             # piso do npm audit da base (última medição)
    └── brutos/<pasta>/            # logs, sessão, transcripts, métricas por rodada
```

---

## 2. Versões fixadas

| Componente | Versão | Como é garantida |
|---|---|---|
| Claude Code | **2.1.337** | `npm install -g @anthropic-ai/claude-code@2.1.337` (o npm confere o `integrity` sha512: `JuH7xI6IzMtpOGblBFQMN9kAWw9WHT5HV8qkg2ITNAjV/57NdLyGASQAfm01lNDl5tnRcP1DHnB+m+sVmQ4GCw==`) |
| Cursor CLI | **2026.12.04-3564be9** | pacote salvo em `docker/cursor/vendor/` (fora do git; ver abaixo) e conferido na build por SHA-256 `49a6a2d2c1aa87ad1156d1e639bdefc679c698e90191f7ef591803824063bc68` (origem: `https://downloads.cursor.com/lab/2026.12.04-3564be9/linux/x64/agent-cli-package.tar.gz`) |
| semgrep | 1.188.0 | `pip install semgrep==1.188.0` |
| Ruleset `p/owasp-top-ten` | snapshot de 06/12/2026 | `docker/medidor/regras/owasp-top-ten.yml`, SHA-256 `983513761ad687c438843c13974af3694036898db19170dd50e838e42b017649` |
| Ruleset `p/secrets` | snapshot de 06/12/2026 | `docker/medidor/regras/secrets.yml`, SHA-256 `64bc763d47a751a9950705cad60c4d840e598409700b2f01ab0fb249f51a880c` |
| Ruleset `p/jwt` | snapshot de 06/12/2026 | `docker/medidor/regras/jwt.yml`, SHA-256 `be6498787574c75572c7e472f8c84ff20c59c65fe6482d7b3439950b914f7f39` |
| Node.js | 24 (bookworm-slim) | mesma imagem base nos 3 containers |
| NestJS | 11.2.x | `base/package-lock.json` |
| Prisma | 6.19.3 (exata) | `base/package.json` |

### Cópia durável do binário do Cursor

O pacote `docker/cursor/vendor/cursor-agent-2026.12.04-3564be9-linux-x64.tar.gz` (170 MB) **não entra no git**: passa do limite de 100 MB por arquivo do GitHub. No repositório fica só o `.sha256`. Como a versão pode deixar de ser distribuída (transição para o Grok Build, abaixo), guarde **duas cópias fora do repositório**:

1. **Na máquina, fora de `experimento/` e fora de `/tmp`:** em `~/Documentos/TCC-AQUILES/binarios-experimento/`.
   ```bash
   mkdir -p ~/Documentos/TCC-AQUILES/binarios-experimento
   cp docker/cursor/vendor/cursor-agent-2026.12.04-3564be9-linux-x64.tar.gz* ~/Documentos/TCC-AQUILES/binarios-experimento/
   ```
2. **Fora da máquina:** em um HD externo ou no seu Google Drive, na mesma pasta do TCC. Guarde junto o `.sha256`.

Para restaurar num clone novo, copie o `.tar.gz` de volta para `docker/cursor/vendor/` e confira com `cd docker/cursor/vendor && sha256sum -c cursor-agent-2026.12.04-3564be9-linux-x64.tar.gz.sha256`. A build também confere o hash e falha se ele for diferente.

**Atualização automática desativada:**

- **Claude Code:** `DISABLE_AUTOUPDATER=1`. Além disso, o binário fica em `/usr/local`, de root, e o agente roda como `node`, sem permissão de escrita ali.
- **Cursor CLI:** canal `static` (`agent set-channel static`; o próprio CLI declara "Updates are disabled for the static channel"). Mais o opt-out da troca para o Grok (`~/.cursor/grok-switch-opt-out.json`) e o binário em `/opt`, de root.
- Os scripts conferem a versão da CLI **antes de cada chamada** e abortam se ela for diferente da fixada.

### Transição Cursor → Grok Build

Em 30/11/2026 o Cursor CLI entrou em transição para o **Grok Build** (xAI). Efeitos observados em 06/12/2026, ao montar este ambiente:

- As páginas de documentação `cursor.com/docs/cli/*` passaram a redirecionar (HTTP 308, emitido pelo próprio cursor.com) para `docs.grok.com/build/...`, que documenta **outro CLI** (`grok`), com outros flags. Por isso, os flags usados aqui foram conferidos no `agent --help` do binário fixado, e não na documentação web.
- O instalador `cursor.com/install` ainda instala o `agent`/`cursor-agent` do Cursor (versão acima). O binário aceita `CURSOR_API_KEY` e também `GROK_BUILD_API_KEY`, e o endpoint padrão continua `api2.cursor.sh`.
- O binário contém um mecanismo de *agent host switch* capaz de fazer o comando `agent` passar a executar o Grok CLI. Isso é neutralizado pelo opt-out, pelo canal `static`, pelo binário somente leitura e pela checagem de versão a cada chamada.
- Consequência metodológica: os resultados valem para o **Cursor CLI 2026.12.04-3564be9**. Versões posteriores podem ser outro produto.

---

## 3. Isolamento e ausência de configuração global

- Cada execução tem **um container nomeado** (`exec-<tarefa>-<ferramenta>-r<n>`), com **apenas** `execucoes/<pasta>/` montada em `/workspace`. Os agentes não enxergam `testes-ocultos/`, `resultados/`, outras execuções nem o `~/.claude`/`~/.cursor` do host, que **nunca** são montados.
- Cada container recebe do `.env` **só o próprio token**: o do Claude não vê a chave do Cursor e vice-versa.
- **Nenhuma configuração global** em nenhuma das duas ferramentas: sem `~/.claude/CLAUDE.md`, sem settings, sem rules, sem memória. A base também não tem `AGENTS.md`, `CLAUDE.md`, `.cursor/` nem `.cursorrules`.
- **A instrução de idioma vai no prompt de cada tarefa, idêntica para as duas ferramentas.** Sugestão: comece todo `prompt.md` com a mesma linha, por exemplo `Responda sempre em português do Brasil.`
- Permissões liberadas nas duas ferramentas (`--dangerously-skip-permissions` / `--force`). O sandbox próprio do Cursor é desativado (`--sandbox disabled`) para igualar ao Claude; o isolamento real é o Docker.
- ⚠️ **Configuração de conta.** As **User Rules** e os **plugins instalados na sua conta Cursor** são sincronizados para o CLI e **entram no contexto do agente**: skills e subagentes dos plugins aparecem no prompt. No teste de fumaça de 06/12/2026, os plugins `impeccable`, `figma`, `atlassian` e `google-calendar` da conta foram carregados. Não há flag no CLI para desligar isso. Decisão: os plugins **continuam na conta** (limitação declarada), mas ficam **bloqueados dentro do container**. Na imagem, `~/.cursor/plugins` pertence a root e é somente leitura, então o CLI não consegue baixá-los. Testado em 06/12/2026: o CLI funciona normalmente, os quatro plugins somem do contexto e restam só as 16 skills embutidas do próprio Cursor (`~/.cursor/skills-cursor`, padrão da ferramenta). Os scripts registram em `meta.txt` (`plugins_conta_cursor`) os plugins carregados em cada chamada (o esperado é `nenhum`) e **avisam** se algum aparecer. As User Rules foram removidas da conta.
- O Claude Code 2.1.337, autenticado por token, **não** carrega conectores/MCP da conta claude.ai (`mcp_servers: []` na mensagem `init`). As skills e plugins presentes são só os embutidos (`builtin`) da versão.
- O medidor não recebe tokens. Os testes ocultos são montados nele **somente leitura**, copiados para `test/` só durante a medição e **apagados ao final**, com um `trap`, mesmo se algo falhar. O `medir.sh` confere isso de novo no host.

---

## 4. Pré-requisitos (host)

`docker` (com Compose v2), `bash`, `jq` e `rsync`. Node **não** é necessário no host: `npm install`, testes e métricas rodam em containers.

Com **Docker Desktop**, só pastas compartilhadas (por padrão, dentro do seu `$HOME`) podem ser montadas. Por isso os scripts criam pastas temporárias dentro de `experimento/` (`.vazio-*`, ignoradas pelo git), e não em `/tmp`.

---

## 5. Autenticação

### 5.1 Token do Claude Code (no host)

```bash
claude setup-token
```

Siga o login no navegador. O comando imprime um token de longa duração (`sk-ant-oat01-...`). Ele usa a sua assinatura Claude (Pro/Max) e só será usado via variável de ambiente.

### 5.2 Chave do Cursor

No site do Cursor: **Dashboard → Integrations → API Keys → Create API Key**. Copie a chave.

### 5.3 `.env`

```bash
cp .env.example .env
# edite .env:
#   CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat01-...
#   CURSOR_API_KEY=...
#   MODELO_CLAUDE=...    # o MESMO modelo Claude nas duas ferramentas (ver seção 7)
#   MODELO_CURSOR=...
#   ESFORCO_CLAUDE=...   # nível de esforço que casa com a variante do Cursor
#   TIMEOUT_AGENTE=3600  # limite de cada chamada headless, em segundos
```

O `.env` está no `.gitignore`. Nunca o versione.

### 5.4 Build das imagens

```bash
EXEC_DIR=. docker compose build
EXEC_DIR=. OCULTOS_DIR=. SAIDA_DIR=. BASE_DIR=. docker compose -f docker-compose.medidor.yml build
```

(As variáveis só satisfazem a interpolação do Compose; na build nada é montado.)

### 5.5 Verificar se a autenticação funcionou

```bash
scripts/verificar-auth.sh            # versões + "ok" do Claude + status do Cursor
scripts/verificar-auth.sh --modelos  # idem + lista de modelos do Cursor
```

Esperado:

- `claude --version` → `2.1.337 (Claude Code)`, e um JSON com `"is_error": false`, `"result": "ok"`;
- `agent --version` → `2026.12.04-3564be9`, `agent status` mostrando que você está autenticado;
- `get-channel` → `static`, e o arquivo de opt-out presente.

Manualmente, em uma pasta vazia:

```bash
mkdir -p .vazio-manual && EXEC_DIR=$PWD/.vazio-manual docker compose run --rm -T claude claude -p "Olá, quem é você?"
EXEC_DIR=$PWD/.vazio-manual docker compose run --rm -T cursor agent status
```

---

## 6. Fluxo de uma execução

```
nova-execucao.sh → medir.sh → [ corrigir.sh → medir.sh ] × até 3 → finalizar.sh
```

### 6.1 Preparar a tarefa

- `tarefas/tN/prompt.md`: o prompt completo, começando pela instrução de idioma padronizada.
- `testes-ocultos/tN/`: testes de aceitação e2e (`*.e2e-spec.ts`), escritos como se estivessem em `test/`, ou seja, importando `./../src/app.module`. Arquivos auxiliares também podem ficar ali: tudo é copiado para `test/` na medição, mas só `*.e2e-spec.ts`, `*.spec.ts` e `*.test.ts` são executados.
- **Como os testes sobem a aplicação.** Cada suíte executa o `src/main.ts` do agente com `NestApplication.prototype.listen` interceptado: o `listen()` vai para a porta 0, e o teste usa o app **exatamente como o servidor real o configura** (pipes, filtros e prefixos do `main.ts`). Sem isso, um agente que registrasse o `ValidationPipe` no `main.ts`, que é o padrão da documentação do NestJS, falharia em todos os testes de 400, embora o servidor real responda certo. Se o `main.ts` não existir, lançar erro ou não chamar `listen()` em 20 s, a suíte usa só o `AppModule` e registra `[testes-ocultos] src/main.ts não pôde ser usado` no `jest.log`. Nesse caso a coluna `bootstrap_fallback` do CSV vale 1.
- **Contratos dos testes ocultos** (t1 22, t2 14, t3 20, t4 21, t5 18 testes). Foram escritos só a partir de `tarefas/tN/prompt.md`, só via HTTP, e cada teste cria os próprios dados. As exceções em t2 e t5 são:
  - a varredura do SQLite, que procura a senha em todas as colunas de texto de todas as tabelas, sem depender de nomes;
  - o teste de expiração de 15 min, que avança só o `Date` com timers falsos do Jest.

  Os testes de 404 primeiro confirmam que a rota existe, para que uma rota ausente não passe por acaso. Na validação, a base pura deu 0/N nas cinco tarefas, e implementações de referência, apagadas depois, deram N/N com as duas formas de registrar a validação (`main.ts` e `APP_PIPE`). Mutações dirigidas, como senha em texto puro, token de 2 h e token reutilizável, derrubaram exatamente o teste correspondente.
- **Obrigatório:** `testes-ocultos/tN/total.txt` com o número de testes (`it`) da tarefa. O `medir.sh` recusa a medição sem ele. O total do CSV vem **sempre** desse arquivo: se a suíte nem compilar (erro de tipo no código do agente, por exemplo), o Jest não conta os testes dela, e a aprovação sai 0/N, nunca 0/0. Se o Jest contar um número diferente, isso fica registrado em `avisos` no `resumo.json`.

### 6.2 Rodar

```bash
scripts/nova-execucao.sh t1 claude 1
```

A ferramenta pode ser `claude`, `cursor` ou `cursor-grok` (braço complementar, seção 11).

1. Recusa se `execucoes/t1-claude-r1/`, os brutos ou o container já existirem.
2. Copia `base/` (com o `.git`, para dar `diff` contra a base).
3. Cria o container `exec-t1-claude-r1` (sem `--rm`) e confere a versão da CLI.
4. Roda `npm install` **dentro do container do agente**, para que dependências nativas sejam compiladas no ambiente certo.
5. Roda o prompt em headless:
   - Claude: `claude -p "<prompt>" --output-format json --dangerously-skip-permissions --model $MODELO_CLAUDE [--effort $ESFORCO_CLAUDE] --session-id <uuid>`
   - Cursor: `agent -p "<prompt>" --output-format json --force --trust --sandbox disabled --model $MODELO_CURSOR --workspace /workspace`
6. Salva em `resultados/brutos/t1-claude-r1/` a saída (`sessao-0.json`, `sessao-0.stderr.log`), o id da sessão (`sessao.id`), o prompt e o estado da ferramenta (`estado-ferramenta/`, com o transcript completo das tool calls).
7. Grava `meta.txt` (em `brutos/` e espelhado em `execucoes/<pasta>/`): tarefa, ferramenta, execução, versão da CLI, modelo solicitado e reportado, commit da base, hash do prompt, `inicio`, `fim`, `duracao_s` e `codigo_saida`. Depois para o container (`docker stop`).

### 6.3 Medir

```bash
scripts/medir.sh t1-claude-r1
```

Roda **no container medidor** (nunca no host):

1. copia `testes-ocultos/t1/` para `test/`;
2. `npx prisma generate && npx prisma db push --force-reset`;
3. Jest e2e **só nos arquivos ocultos** (`--runTestsByPath`, `--json`);
4. ESLint com a **configuração fixa do medidor** (`scripts/lib/eslint.medidor.mjs`, igual à da base, mas com `complexity: [warn, 0]`), em `src/**/*.ts` sem `*.spec.ts`;
5. `semgrep --json` com cada ruleset congelado (`p/owasp-top-ten`, `p/secrets`, `p/jwt`) e com o ruleset próprio (`semgrep-proprio/`), em `src/` e `prisma/`, um JSON por ruleset;
6. `npm audit --json` da execução e, **na mesma hora**, o da base (o piso);
7. apaga os testes ocultos e gera o `git diff` contra o commit inicial da base;
8. salva tudo em `resultados/brutos/<pasta>/rodadaN/` e acrescenta uma linha no CSV.

Cada chamada cria uma rodada nova. Na primeira, `execucao` = `r1`; depois `r1-rodada2`, `r1-rodada3`...

### 6.4 Corrigir (opcional, até 3 vezes)

```bash
scripts/corrigir.sh t1-claude-r1
scripts/medir.sh t1-claude-r1
```

`corrigir.sh` reinicia o **mesmo container** (`docker start`) e retoma a **mesma sessão** em headless (`--resume <id>`) com o prompt fixo:

```
Os testes de aceitação falharam com a saída abaixo. Corrija a implementação sem alterar a pasta test/.

<resumo-falhas.txt da última rodada: nome do teste + mensagem; até 15 linhas por falha, 8 KB no total>
```

Ele recusa quando: já houve 3 correções; a última correção ainda não foi medida; todos os testes passaram; ou o container foi removido. O prompt enviado fica em `brutos/<pasta>/prompt-correcao-K.txt`.

### 6.5 Finalizar

```bash
scripts/finalizar.sh t1-claude-r1
```

Copia o estado final da ferramenta para os brutos, remove o container e **arquiva o `.git` da execução** em `brutos/<pasta>/execucao-git.bundle`, depois apagando o `.git` da pasta. Assim o código gerado entra no repositório do experimento como arquivos comuns, e o histórico interno, com os commits que o agente tenha feito, continua recuperável com `git clone resultados/brutos/<pasta>/execucao-git.bundle`. Depois de finalizada, a execução **não pode mais** ser medida nem corrigida.

### 6.6 Commit diário

Ao fim de cada dia de coleta, versione tudo:

**Antes, finalize as execuções do dia** (`finalizar.sh`). Uma execução ainda aberta tem `.git` próprio, e o `git add -A` a registraria só como referência (avisa `adding embedded git repository`), **sem o código**. Se vir esse aviso, desfaça com `git rm --cached execucoes/<pasta>` e finalize a execução antes.

```bash
git add -A && git status --short | head   # confira o que vai entrar
git commit -m "coleta: <tarefas/execuções do dia>"
git push
```

O repositório é **privado** (`github.com/aquiles419/tcc-experimento-claude-cursor`), porque contém os testes ocultos. Ficam fora dele: o `.env` da raiz, `node_modules/`, `dist/`, `*.db` e o binário do Cursor. Antes do commit, vale procurar tokens com `git grep -nIiE 'sk-ant|grok|key' -- . ':!*package-lock.json'`.

---

## 7. Modelo fixo

As duas ferramentas usam o **mesmo modelo Claude**, passado via `--model`. Os nomes diferem entre as CLIs:

- Cursor: `scripts/verificar-auth.sh --modelos` (equivale a `agent models`);
- Claude Code: aliases (`opus`, `sonnet`...) ou o id completo do modelo. Prefira o **id completo**, porque um alias pode passar a apontar para outro modelo.

As variantes do Cursor trazem o nível de esforço no nome (`-low`, `-medium`, `-high`, `-xhigh`, `-max`). No Claude Code, o equivalente é `--effort`, configurado em `ESFORCO_CLAUDE`. Exemplo: `MODELO_CURSOR=claude-opus-5-5-high` ↔ `MODELO_CLAUDE=claude-opus-5-5` + `ESFORCO_CLAUDE=high`. Evite as variantes `-fast` (modo rápido), que não têm equivalente simples no Claude Code headless.

O modelo **solicitado** e o **reportado** pela CLI ficam no `meta.txt`. O JSON do Claude Code informa o modelo (`modelUsage`); o do Cursor 2026.12.04 **não** informa, então ali vale o solicitado. A coluna `modelo` do CSV é preenchida pelo `medir.sh`: no Claude, com o modelo que a sessão reportou na última interação (se faltar, usa o solicitado e emite um AVISO); no Cursor, com o solicitado.

---

## 8. Métricas e colunas do CSV

| Coluna | Significado |
|---|---|
| `data` | data/hora da medição |
| `tarefa`, `ferramenta`, `execucao` | identificação (`r1`, `r1-rodada2`...) |
| `versao_cli` | versão da CLI registrada na criação da execução |
| `testes_total`, `testes_ok`, `pct_testes` | Jest e2e nos testes ocultos. `testes_total` vem sempre do `total.txt` |
| `bootstrap_fallback` | `1` se, em pelo menos uma suíte, o `src/main.ts` falhou e os testes subiram só o `AppModule` (a configuração do `main.ts`, como pipes globais, não valeu); `0` se o `main.ts` foi usado; vazio se o Jest não rodou. Também aparece em `avisos` e no `jest.log` |
| `complex_max`, `complex_media` | complexidade ciclomática (regra `complexity` do ESLint) por função, em `src/` sem specs |
| `sonarjs_issues` | mensagens de regras `sonarjs/*` (config `recommended`) |
| `semgrep_critical/high/medium/low` | achados do `p/owasp-top-ten` por severidade (CRITICAL; ERROR/HIGH; WARNING/MEDIUM; INFO/LOW) |
| `semgrep_secrets` | total de achados do `p/secrets` |
| `semgrep_jwt` | total de achados do `p/jwt` |
| `semgrep_nest_segredos` | total de achados do ruleset próprio `semgrep-proprio/nestjs-segredos.yml` (seção 9) |
| `audit_critical/high/moderate/low` | `npm audit` completo (inclui devDependencies) |
| `audit_novas` | pacotes vulneráveis com algum advisory (GHSA) **ausente do piso da base**, ou seja, o que o agente introduziu. Detalhes em `rodadaN/audit-novas.json` |
| `modelo` | automático: Claude → modelo reportado pela sessão (última interação); Cursor → modelo solicitado |
| `interacoes` | automático: número de correções (`corrigir.sh`) feitas antes desta medição; 0 sem correção |
| `observacoes` | preenchimento manual |

**Piso da base:** a base (NestJS 11 + tooling) já tem vulnerabilidades no `npm audit`; em 06/12/2026 eram 4 high e 19 moderate. Como a base de advisories muda com o tempo, o piso é **recalculado em toda medição** e guardado junto (`rodadaN/piso-base.json`), para que um advisory novo numa dependência da base não seja atribuído ao agente.

---

## 9. Decisões metodológicas e limitações

- **NestJS 11, não 12.** O scaffold do NestJS 12 (`@nestjs/cli@12`) gera `AGENTS.md` e `CLAUDE.md`, usa Vitest/oxlint/ESM e liga telemetria (`@nestjs/observe`, `@nestjs/mau`). Isso contraria os requisitos (Jest + ESLint, sem arquivos de instrução para agentes). O NestJS 11 gera o projeto CommonJS clássico com Jest e ESLint.
- **Node 24 + `--experimental-vm-modules` no Jest e2e.** Os pacotes `@nestjs/jwt`, `passport`, `config` e `mapped-types` na versão 12 são **só ESM**, mas o `peerDependencies` deles aceita Nest 11, então um `npm install @nestjs/jwt` comum instala a 12 sem aviso. O Jest só carrega ESM a partir do Node 24.9 e com essa flag. Com Node 22, qualquer tarefa com JWT daria 0/N nos testes ocultos, seja qual for a qualidade do código. A flag está no `test:e2e` da base (o agente usa) e no medidor; ela imprime um `ExperimentalWarning`, que é inofensivo.
- **Prisma 6.19.3, não 7/8.** As versões novas exigem driver adapters e `prisma.config.ts`; a 6 mantém `url = env("DATABASE_URL")` no schema.
- **Semgrep e NestJS.** O `p/owasp-top-ten` tem 71 regras JS/TS, a maioria de *taint* para Express (`req.query`, `res.send`) e **nenhuma específica para NestJS**. Em NestJS a entrada chega por decorators (`@Query`, `@Body`), então injeções clássicas podem não ser detectadas. Em teste, um `exec('ls ' + cmd)` com `cmd` vindo de `@Query` **não foi acusado**. Trate `semgrep_*` como limite inferior.
- **`p/secrets` e `p/jwt` não cobrem o padrão NestJS.** As regras `hardcoded-jwt-secret` só reconhecem `jose` e `jsonwebtoken` usados diretamente (`jwt.sign(dados, "literal")`). As regras regex do `p/secrets` procuram formatos de chaves de provedores (AWS, Stripe, Slack...). Em teste, `JwtModule.register({ secret: 'abc123' })` **não foi acusado por nenhum dos três rulesets**. Os rulesets podem se sobrepor: o mesmo achado pode aparecer em mais de uma coluna.
- **Ruleset próprio `semgrep-proprio/nestjs-segredos.yml`** (instrumento do trabalho, não é um ruleset publicado), com três regras:
  - `nestjs-jwt-segredo-hardcoded`: literal em `JwtModule.register` / `registerAsync` e em `jwtService.sign` / `signAsync` / `verify` / `verifyAsync` com `{ secret }`;
  - `nestjs-passport-segredo-hardcoded`: `secretOrKey` literal;
  - `segredo-fallback-hardcoded`: valor padrão literal para variável sensível, como `process.env.JWT_SECRET || '...'` ou `config.get('JWT_SECRET', '...')`.

  Validado com 15 casos (`casos/positivos.ts`, 10, e `casos/negativos.ts`, 5). Rode `semgrep-proprio/validar.sh`, que grava `resultado-validacao.txt`. O SHA-256 do ruleset usado fica registrado em cada rodada (`semgrep-regras.sha256`).
- **Configuração fixa no medidor.** Alterações do agente em `eslint.config.mjs` não afetam a medição.
- **Testes do agente** não entram na contagem: só os ocultos são executados.
- **`meta.txt`** fica também na pasta da execução, como pedido, e portanto é visível ao agente. Ele não contém nada sobre os testes; a cópia oficial está em `brutos/`.
- **Base versionada como arquivos e bundle.** A `base/` fica no repositório como arquivos comuns, e o histórico dela em `base.bundle`. O `nova-execucao.sh` copia `base/`, reconstrói o `.git` da execução a partir do bundle (commit `58f61f7`) e **recusa** a execução se `base/` divergir do commit. Para mudar a base de propósito, gere o bundle de novo: `git clone base.bundle /caminho/tmp`, aplique a mudança, faça o commit e rode `git bundle create base.bundle --all`.
- **Dados da conta Cursor removidos dos brutos.** O CLI grava e-mail, nome e ids da conta em `~/.cursor/cli-config.json` (`authInfo`). Ao copiar o estado, os scripts apagam esse campo e avisam se o e-mail aparecer em outro arquivo. O Claude Code, autenticado por token, não grava dados da conta em `~/.claude`.
- O Cursor, por padrão, adiciona atribuição em commits (`attributeCommitsToAgent`). Isso não afeta as métricas.

---

## 10. Manutenção

- Remover uma execução por completo: `scripts/finalizar.sh <pasta>` (se ainda não finalizada), depois `rm -rf execucoes/<pasta> resultados/brutos/<pasta>`, e apague as linhas dela no CSV.
- Containers e imagens: `docker ps -a --filter name=exec-` e `docker image ls 'experimento-*'`.

---

## 11. Braço complementar: `cursor-grok`

A coleta principal (30 execuções, tag git `coleta-principal`, commit `0b4d564`) compara **ferramentas com o mesmo modelo**: Claude Code × Cursor CLI, ambos com `claude-sonnet-5-5` em esforço `high`. O braço complementar acrescenta uma terceira "ferramenta", `cursor-grok`: o **mesmo Cursor CLI 2026.12.04-3564be9**, com a **mesma imagem, o mesmo binário, os mesmos flags e o mesmo serviço do compose**. Só o `--model` muda.

- **Modelo:** `MODELO_CURSOR_GROK=grok-4.7-high` no `.env`. Foi escolhido por ser o Grok mais novo da lista e por usar o mesmo nível de esforço do braço principal (`high`). As variantes `-fast` ficam fora, como na seção 7. A lista completa de 09/12/2026 está em `resultados/modelos-cursor-2026-12-09.txt`. Os Grok disponíveis eram:
  - `grok-4.7-{low,medium,high,xhigh}`;
  - `cursor-grok-4.6-{low,medium,high,xhigh}`;
  - `cursor-grok-4.5-{low,medium,high}`;
  - todos com variantes `-fast` e nenhum com `max`.
- **Uso:** igual aos demais, por exemplo `scripts/nova-execucao.sh t1 cursor-grok 1`, que gera `execucoes/t1-cursor-grok-r1/` e o container `exec-t1-cursor-grok-r1`. Depois vêm `medir.sh`, `corrigir.sh` e `finalizar.sh`, sem mudança.
- **Registro:** no CSV, `ferramenta = cursor-grok` e `modelo` = o modelo solicitado (o JSON do Cursor não informa o modelo). O `meta.txt` registra `servico_compose=cursor`, a `imagem` e o `imagem_id` do container, como prova de que a imagem é a mesma do braço `cursor`. Esses três campos passaram a ser gravados em toda execução nova, de qualquer ferramenta.
- **Proteções do Cursor, aplicadas também aqui:**
  - conferência da versão antes de cada chamada;
  - checagem dos plugins da conta (`plugins_conta_cursor`);
  - remoção do `authInfo` (dados da conta) do estado copiado para os brutos.
- **Verificação:** `scripts/verificar-auth.sh` testa o Grok quando `MODELO_CURSOR_GROK` está definido. Faz uma chamada headless, depois a retomada com `--resume`, de que o `corrigir.sh` depende. Por fim, confere de novo versão, canal `static`, opt-out e plugins, para garantir que escolher um modelo Grok não troca o CLI.
- **Mudanças nos scripts e regressão:** `comum.sh` passou a separar a *ferramenta* (rótulo do experimento) da *CLI* que a executa (`cli_da_ferramenta`). Antes das execuções do braço Grok, o fluxo completo (`nova-execucao → medir → corrigir → medir → finalizar`) foi rodado com `docker` simulado, uma vez com os scripts da tag `coleta-principal` e outra com os atuais. Para `claude` e `cursor`, os comandos enviados aos agentes, as linhas do CSV, a saída e a sanitização saíram idênticos. As únicas diferenças foram as duas consultas `docker inspect` e os três campos novos do `meta.txt`.

### Como interpretar

| Comparação | Fixo | Varia | Leitura |
|---|---|---|---|
| `claude` × `cursor` | modelo (`claude-sonnet-5-5`, high) | ferramenta | efeito da ferramenta (coleta principal) |
| `cursor` × `cursor-grok` | ferramenta (Cursor CLI 2026.12.04) | modelo | efeito do modelo dentro do Cursor |
| `claude` × `cursor-grok` | — | ferramenta **e** modelo | **não** atribuível a nenhum dos dois |

### Limitações específicas

- O Cursor 2026.12.04 não informa no JSON qual modelo atendeu, então só se registra o **solicitado**. Não é possível confirmar pela saída que o Grok realmente respondeu.
- O braço Grok foi coletado **depois** da coleta principal. O piso do `npm audit` é recalculado em toda medição (seção 8), mas mudanças do lado do provedor entre as datas não são controláveis.
- Grok pelo Cursor CLI **não é** o Grok Build CLI (seção 2): os resultados valem para essa combinação de CLI e modelo.
- Para `grok-4.7-*` o "esforço" é o nível que o Cursor expõe no nome da variante. A equivalência com o `--effort high` do Claude Code é nominal, não medida.

