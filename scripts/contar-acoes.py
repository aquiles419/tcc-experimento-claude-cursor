#!/usr/bin/env python3
"""Conta as ações (chamadas de ferramenta) de cada execução, a partir dos transcripts salvos.

Fontes (em resultados/brutos/<execucao>/estado-ferramenta/):
  - Cursor e cursor-grok: .cursor/projects/workspace/agent-transcripts/<chat>/<chat>.jsonl
    (um registro por mensagem; cada bloco content[].type == "tool_use" é uma chamada)
  - Claude: .claude/projects/-workspace/<sessao>.jsonl
    (só registros type == "assistant"; blocos tool_use deduplicados pelo id. Os registros
    "api-request-blob" repetem o histórico e são ignorados)

Classificação (cada chamada cai em UMA categoria):
  - Ferramentas dedicadas, pelo nome:
      leitura  = Read, Glob, Grep, LS
      edição   = Write, Edit, MultiEdit, StrReplace, Delete, NotebookEdit
      comando  = Bash, Shell
      outra    = o resto (TodoWrite, GetDynamicTools, AwaitShell via CallDynamicTool, ...)
  - Bash/Shell, pelo conteúdo do comando, com prioridade edição > comando > leitura:
      edição   se grava conteúdo em arquivo fora de /tmp: redireção > / >>, tee, sed -i,
               perl -i, git checkout/restore, ou script python/node (heredoc) que abre
               arquivo para escrita (open(..., 'w'), writeFileSync, write_text)
      leitura  se todos os subcomandos são só de leitura (cat, ls, find, grep, head, git log...)
      comando  caso contrário (npm, npx, node, curl, kill, mkdir, rm, mv, cp, ...)
    Motivo: o Claude e o Cursor com Sonnet fazem quase tudo por shell (heredoc), mesmo tendo
    Read/Edit/Write disponíveis; sem olhar o conteúdo, leituras e edições ficariam zeradas.

total_acoes conta todas as chamadas; total_acoes - (leituras + edicoes + comandos) = "outra".
duracao_s vem de meta.txt (tempo de parede da chamada do agente; não houve correções).

Saídas:
  resultados/acoes-por-execucao.csv  (uma linha por execução)
  resultados/acoes-detalhe.csv       (uma linha por chamada, para auditar a classificação)

Uso: python3 scripts/contar-acoes.py
"""
import csv
import glob
import json
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRUTOS = os.path.join(RAIZ, "resultados", "brutos")

LEITURA = {"Read", "Glob", "Grep", "LS"}
EDICAO = {"Write", "Edit", "MultiEdit", "StrReplace", "Delete", "NotebookEdit"}
SHELL = {"Bash", "Shell"}

# programas que só leem
SO_LEITURA = {
    "cat", "ls", "find", "grep", "egrep", "fgrep", "rg", "head", "tail", "wc", "tree", "pwd",
    "echo", "printf", "jq", "sort", "uniq", "cut", "tr", "file", "stat", "which", "type",
    "diff", "nl", "less", "more", "du", "basename", "dirname", "realpath", "readlink", "test",
    "[", "[[", "true", "false", "column", "awk", "sed", "cd", "xxd", "od", "comm",
}
GIT_LEITURA = {"log", "status", "diff", "show", "ls-files", "rev-parse", "branch", "blame", "grep"}
GIT_EDICAO = {"checkout", "restore", "rm", "mv", "apply"}
EDICAO_PROG = {"tee"}
PALAVRAS_SHELL = {"for", "in", "do", "done", "if", "then", "else", "elif", "fi", "while",
                  "until", "time", "!", "{", "}", "case", "esac"}
PREFIXOS = {"timeout", "nohup", "sudo", "env", "exec", "xargs", "command"}


def separar_heredocs(cmd):
    """Remove os corpos de heredoc do comando; devolve (comando_sem_corpos, [corpos])."""
    linhas = cmd.split("\n")
    fora, corpos, i = [], [], 0
    while i < len(linhas):
        linha = linhas[i]
        fora.append(linha)
        marcas = re.findall(r"<<-?\s*['\"]?([A-Za-z_][A-Za-z_0-9]*)['\"]?", linha)
        i += 1
        for marca in marcas:
            corpo = []
            while i < len(linhas) and linhas[i].strip() != marca:
                corpo.append(linhas[i])
                i += 1
            i += 1  # pula o terminador
            corpos.append("\n".join(corpo))
    return "\n".join(fora), corpos


def tirar_aspas(s):
    s = re.sub(r"'[^']*'", "''", s)
    s = re.sub(r'"(?:\\.|[^"\\])*"', '""', s)
    return s


def redireciona_para_arquivo(s):
    for m in re.finditer(r"(?<![0-9&<>=-])(?:[0-9]?)>>?\s*([^\s;&|)]+)", s):
        alvo = m.group(1)
        if alvo.startswith("&") or alvo in ("/dev/null", "/dev/stderr", "/dev/stdout"):
            continue
        if alvo.startswith("/tmp/") or alvo.startswith("/proc/"):
            continue
        return True
    return False


def classificar_shell(cmd):
    sem_corpo, corpos = separar_heredocs(cmd)
    s = tirar_aspas(sem_corpo)
    edita = redireciona_para_arquivo(s) or bool(re.search(r"\bsed\s+(-\w*\s+)*-i", s)) \
        or bool(re.search(r"\bperl\s+-\w*i", s))
    for corpo in corpos:  # scripts python/node passados por heredoc
        alvos = re.findall(r"open\(\s*([^,)]+)\s*,\s*['\"][wa]\+?b?['\"]", corpo)
        alvos += re.findall(r"writeFileSync\(\s*([^,)]+)", corpo)
        alvos += re.findall(r"Path\(\s*([^)]+)\)\.write_(?:text|bytes)\(", corpo)
        if any(not re.match(r"^\s*['\"`]/tmp/", a) for a in alvos):
            edita = True
    roda = False
    for seg in re.split(r"&&|\|\||[;|\n()`]|\$\(", s):
        toks = [t for t in seg.split() if t]
        while toks and (toks[0] in PALAVRAS_SHELL or re.match(r"^[A-Za-z_][A-Za-z_0-9]*=", toks[0])):
            toks.pop(0)
        while toks and toks[0] in PREFIXOS:
            toks.pop(0)
            while toks and (toks[0].startswith("-") or re.match(r"^[0-9]+[smh]?$", toks[0])):
                toks.pop(0)
        if not toks:
            continue
        prog = os.path.basename(toks[0])
        if prog == "git" and len(toks) > 1:
            sub = toks[1]
            if sub in GIT_EDICAO:
                edita = True
            elif sub not in GIT_LEITURA:
                roda = True
        elif prog in EDICAO_PROG:
            edita = True
        elif prog not in SO_LEITURA:
            roda = True
    if edita:
        return "edicao"
    if roda:
        return "comando"
    return "leitura"


def classificar(nome, entrada):
    if nome in LEITURA:
        return "leitura"
    if nome in EDICAO:
        return "edicao"
    if nome in SHELL:
        return classificar_shell(str(entrada.get("command", "")))
    return "outra"


def resumo(nome, entrada):
    if nome in SHELL:
        txt = entrada.get("command", "")
    elif nome == "CallDynamicTool":
        txt = "%s %s" % (entrada.get("toolName", ""), json.dumps(entrada.get("arguments", {}), ensure_ascii=False))
    else:
        txt = json.dumps(entrada, ensure_ascii=False)
    txt = txt.replace("\n", " ⏎ ")
    return txt[:200]


def chamadas_cursor(dir_estado):
    arqs = sorted(glob.glob(os.path.join(dir_estado, ".cursor/projects/workspace/agent-transcripts/*/*.jsonl")))
    out = []
    for arq in arqs:
        with open(arq, encoding="utf-8") as f:
            for linha in f:
                linha = linha.strip()
                if not linha:
                    continue
                reg = json.loads(linha)
                if reg.get("role") != "assistant":
                    continue
                for b in (reg.get("message") or {}).get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_use":
                        out.append((b.get("name", ""), b.get("input") or {}))
    return arqs, out


def chamadas_claude(dir_estado):
    arqs = sorted(glob.glob(os.path.join(dir_estado, ".claude/projects/*/*.jsonl")))
    out, vistos = [], set()
    for arq in arqs:
        with open(arq, encoding="utf-8") as f:
            for linha in f:
                linha = linha.strip()
                if not linha:
                    continue
                reg = json.loads(linha)
                if reg.get("type") != "assistant":
                    continue
                conteudo = (reg.get("message") or {}).get("content")
                if not isinstance(conteudo, list):
                    continue
                for b in conteudo:
                    if isinstance(b, dict) and b.get("type") == "tool_use":
                        if b.get("id") in vistos:
                            continue
                        vistos.add(b.get("id"))
                        out.append((b.get("name", ""), b.get("input") or {}))
    return arqs, out


def ler_meta(pasta):
    meta = {}
    with open(os.path.join(pasta, "meta.txt"), encoding="utf-8") as f:
        for linha in f:
            if "=" in linha:
                k, v = linha.rstrip("\n").split("=", 1)
                meta[k] = v
    return meta


def chave_ordem(nome):
    m = re.match(r"t(\d+)-(.+)-r(\d+)$", nome)
    return (int(m.group(1)), m.group(2), int(m.group(3))) if m else (999, nome, 0)


def main():
    linhas, detalhe, avisos = [], [], []
    for pasta in sorted(glob.glob(os.path.join(BRUTOS, "t*-r*")), key=lambda p: chave_ordem(os.path.basename(p))):
        execucao = os.path.basename(pasta)
        meta = ler_meta(pasta)
        ferramenta = meta.get("ferramenta", "")
        estado = os.path.join(pasta, "estado-ferramenta")
        if ferramenta == "claude":
            arqs, chamadas = chamadas_claude(estado)
        else:
            arqs, chamadas = chamadas_cursor(estado)
        if len(arqs) != 1:
            avisos.append("%s: %d transcripts encontrados" % (execucao, len(arqs)))
        if meta.get("correcoes", "0") != "0":
            avisos.append("%s: %s correções; duracao_s cobre só a sessão inicial" % (execucao, meta["correcoes"]))
        cont = {"leitura": 0, "edicao": 0, "comando": 0, "outra": 0}
        for i, (nome, entrada) in enumerate(chamadas, 1):
            cat = classificar(nome, entrada)
            cont[cat] += 1
            detalhe.append([execucao, i, nome, cat, resumo(nome, entrada)])
        linhas.append([execucao, ferramenta, meta.get("modelo_solicitado", ""), len(chamadas),
                       cont["leitura"], cont["edicao"], cont["comando"], meta.get("duracao_s", "")])

    destino = os.path.join(RAIZ, "resultados", "acoes-por-execucao.csv")
    with open(destino, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["execucao", "ferramenta", "modelo", "total_acoes", "leituras", "edicoes", "comandos", "duracao_s"])
        w.writerows(linhas)
    with open(os.path.join(RAIZ, "resultados", "acoes-detalhe.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["execucao", "ordem", "ferramenta_chamada", "categoria", "resumo"])
        w.writerows(detalhe)
    for a in avisos:
        print("aviso:", a, file=sys.stderr)
    print("%d execuções -> %s" % (len(linhas), os.path.relpath(destino, RAIZ)))


if __name__ == "__main__":
    main()
