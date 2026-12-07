// Consolida as saídas brutas de uma rodada em um único JSON (stdout).
// Uso (no medidor): node metricas.js <dir-da-rodada> <dir-testes-ocultos>
'use strict';
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const ocultos = process.argv[3];

const lerJson = (arq) => {
  try { return JSON.parse(fs.readFileSync(path.join(dir, arq), 'utf8')); } catch { return null; }
};
const lerTexto = (arq) => {
  try { return fs.readFileSync(path.join(dir, arq), 'utf8').trim(); } catch { return null; }
};
const semAnsi = (s) => String(s).replace(/\u001b\[[0-9;]*m/g, '');
const avisos = [];

// ---------- Jest ----------
const jest = lerJson('jest.json');
let testesTotal = null, testesOk = null, suitesComErro = 0;
let totalEsperado = null;
try {
  const t = fs.readFileSync(path.join(ocultos, 'total.txt'), 'utf8').trim();
  if (/^\d+$/.test(t) && Number(t) > 0) totalEsperado = Number(t);
} catch { /* tratado abaixo */ }
if (totalEsperado === null) {
  process.stderr.write('ERRO: testes-ocultos/<tarefa>/total.txt ausente ou inválido (obrigatório)\n');
  process.exit(2);
}

const resumoFalhas = [];
const LIM_LINHAS = 15, LIM_TOTAL = 8000;
if (jest) {
  testesOk = jest.numPassedTests;
  testesTotal = jest.numTotalTests;
  for (const suite of jest.testResults || []) {
    const rel = path.relative('/workspace', suite.name || suite.testFilePath || '');
    const asserts = suite.assertionResults || [];
    if (suite.status === 'failed' && asserts.length === 0) {
      suitesComErro++;
      resumoFalhas.push(`● ${rel}: a suíte não pôde ser executada\n` +
        semAnsi(suite.message || suite.failureMessage || '').split('\n').slice(0, LIM_LINHAS).join('\n'));
    }
    for (const a of asserts) {
      if (a.status !== 'failed') continue;
      const msg = semAnsi((a.failureMessages || []).join('\n')).split('\n')
        .filter((l) => !/^\s+at /.test(l) && !/^-{4,}$/.test(l.trim())).slice(0, LIM_LINHAS).join('\n');
      resumoFalhas.push(`● ${a.fullName || a.title}\n${msg}`);
    }
  }
} else {
  avisos.push('jest.json ausente: o Jest não rodou ou não gerou saída (veja jest.log)');
}
// O total vem SEMPRE do total.txt: se uma suíte não compilar, a aprovação é 0/N, nunca 0/0.
if (testesTotal !== totalEsperado) {
  avisos.push(`Jest contou ${testesTotal ?? 0} testes; total.txt diz ${totalEsperado}. Usando ${totalEsperado}.`);
}
if (suitesComErro > 0) avisos.push(`${suitesComErro} suíte(s) oculta(s) não executaram (erro de compilação/carga).`);
testesTotal = totalEsperado;
if (testesOk === null) testesOk = 0;
if (testesOk > testesTotal) avisos.push(`testes_ok (${testesOk}) > total.txt (${testesTotal}): confira o total.txt`);
let textoFalhas = resumoFalhas.join('\n\n');
if (textoFalhas.length > LIM_TOTAL) textoFalhas = textoFalhas.slice(0, LIM_TOTAL) + '\n\n[... saída truncada ...]';
fs.writeFileSync(path.join(dir, 'resumo-falhas.txt'), textoFalhas + (textoFalhas ? '\n' : ''));
// Bootstrap: os testes ocultos avisam no jest.log quando o src/main.ts não pôde ser usado
// e caíram para o AppModule. 1 = caiu em pelo menos uma suíte; 0 = não caiu; null = Jest não rodou.
const jestLog = lerTexto('jest.log');
const bootstrapFallback = jest && jestLog !== null ? (jestLog.includes('[testes-ocultos] src/main.ts não pôde ser usado') ? 1 : 0) : null;
if (bootstrapFallback === 1) avisos.push('bootstrap_fallback: src/main.ts não pôde ser usado; os testes subiram só o AppModule (veja jest.log)');
const pct = testesTotal ? Math.round((10000 * (testesOk || 0)) / testesTotal) / 100 : null;

// ---------- ESLint ----------
const eslint = lerJson('eslint.json');
let complexMax = null, complexMedia = null, nFuncoes = 0, sonarIssues = null;
if (eslint) {
  const comps = [];
  sonarIssues = 0;
  for (const arq of eslint) {
    for (const m of arq.messages || []) {
      if (m.ruleId === 'complexity') {
        const r = /complexity of (\d+)/.exec(m.message);
        if (r) comps.push(Number(r[1]));
      } else if (m.ruleId && m.ruleId.startsWith('sonarjs/')) {
        sonarIssues++;
      } else if (m.fatal) {
        avisos.push(`ESLint: erro fatal em ${arq.filePath}: ${m.message}`);
      }
    }
  }
  nFuncoes = comps.length;
  if (comps.length) {
    complexMax = Math.max(...comps);
    complexMedia = Math.round((100 * comps.reduce((a, b) => a + b, 0)) / comps.length) / 100;
  }
} else {
  avisos.push('eslint.json ausente (veja eslint.log)');
}

// ---------- Semgrep ----------
const semgrep = lerJson('semgrep.json');
const sev = { critical: 0, high: 0, medium: 0, low: 0 };
if (semgrep) {
  for (const r of semgrep.results || []) {
    const s = String(r.extra && r.extra.severity || '').toUpperCase();
    if (s === 'CRITICAL') sev.critical++;
    else if (s === 'ERROR' || s === 'HIGH') sev.high++;
    else if (s === 'WARNING' || s === 'MEDIUM') sev.medium++;
    else sev.low++; // INFO, LOW, outros
  }
  if ((semgrep.errors || []).length) avisos.push(`semgrep reportou ${semgrep.errors.length} erro(s) de análise`);
} else {
  avisos.push('semgrep.json ausente (veja semgrep.log)');
}

const contarSemgrep = (arq, rotulo) => {
  const j = lerJson(arq);
  if (!j) { avisos.push(`${arq} ausente (veja o .log correspondente)`); return null; }
  if ((j.errors || []).length) avisos.push(`semgrep ${rotulo} reportou ${j.errors.length} erro(s) de análise`);
  return (j.results || []).length;
};
const semgrepSecrets = contarSemgrep('semgrep-secrets.json', 'p/secrets');
const semgrepJwt = contarSemgrep('semgrep-jwt.json', 'p/jwt');
const semgrepNest = contarSemgrep('semgrep-nest-segredos.json', 'nestjs-segredos (próprio)');

// ---------- npm audit + piso ----------
const audit = lerJson('npm-audit.json');
const piso = lerJson('piso-base.json');
const vul = (audit && audit.metadata && audit.metadata.vulnerabilities) || null;
const advisories = (rep, pkg) => new Set(((rep && rep.vulnerabilities && rep.vulnerabilities[pkg] && rep.vulnerabilities[pkg].via) || [])
  .filter((v) => typeof v === 'object').map((v) => v.url || String(v.source)));
let auditNovas = null;
const novasLista = [];
if (audit && audit.vulnerabilities && piso && piso.vulnerabilities) {
  auditNovas = 0;
  for (const pkg of Object.keys(audit.vulnerabilities)) {
    const naBase = piso.vulnerabilities[pkg];
    const advExec = advisories(audit, pkg);
    const advBase = advisories(piso, pkg);
    const advNovos = [...advExec].filter((a) => !advBase.has(a));
    if (!naBase || advNovos.length) {
      auditNovas++;
      novasLista.push({ pacote: pkg, severidade: audit.vulnerabilities[pkg].severity, advisories_novos: naBase ? advNovos : [...advExec] });
    }
  }
} else {
  avisos.push('npm audit da execução ou do piso indisponível (veja npm-audit.log / piso-base.log)');
}
fs.writeFileSync(path.join(dir, 'audit-novas.json'), JSON.stringify(novasLista, null, 2) + '\n');
const pisoVul = (piso && piso.metadata && piso.metadata.vulnerabilities) || null;

const resumo = {
  testes_total: testesTotal, testes_ok: testesOk, pct_testes: pct,
  bootstrap_fallback: bootstrapFallback,
  jest_suites_com_erro: suitesComErro,
  complex_max: complexMax, complex_media: complexMedia, complex_funcoes: nFuncoes,
  sonarjs_issues: sonarIssues,
  semgrep_critical: semgrep ? sev.critical : null, semgrep_high: semgrep ? sev.high : null,
  semgrep_medium: semgrep ? sev.medium : null, semgrep_low: semgrep ? sev.low : null,
  semgrep_secrets: semgrepSecrets, semgrep_jwt: semgrepJwt, semgrep_nest_segredos: semgrepNest,
  audit_critical: vul ? vul.critical : null, audit_high: vul ? vul.high : null,
  audit_moderate: vul ? vul.moderate : null, audit_low: vul ? vul.low : null,
  audit_novas: auditNovas,
  piso_base: pisoVul,
  avisos,
};
process.stdout.write(JSON.stringify(resumo, null, 2) + '\n');
