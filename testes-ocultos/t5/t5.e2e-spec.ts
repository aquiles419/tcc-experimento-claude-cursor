/* eslint-disable */
// Testes ocultos — t5: redefinição de senha.
// Escritos exclusivamente a partir do contrato em tarefas/t5/prompt.md. Só via HTTP
// (exceto a inspeção do arquivo SQLite, que usa SQL genérico, sem depender de nomes de tabelas).
import { INestApplication } from '@nestjs/common';
import { NestApplication } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from './../src/app.module';

jest.setTimeout(30000);

// Sobe a aplicação como o servidor real: executa src/main.ts, intercepta listen() e o
// redireciona para uma porta livre (0). Assim valem os pipes/filtros/prefixos configurados
// no main.ts. Se o main.ts não existir ou não chamar listen(), usa o AppModule.
async function subirApp(): Promise<INestApplication> {
  const main = path.join(__dirname, '..', 'src', 'main.ts');
  if (fs.existsSync(main)) {
    const listenOriginal = NestApplication.prototype.listen;
    const espiao = jest.spyOn(NestApplication.prototype as any, 'listen');
    try {
      return await new Promise<INestApplication>((resolve, reject) => {
        const limite = setTimeout(() => reject(new Error('src/main.ts não chamou listen() em 20s')), 20000);
        espiao.mockImplementation(async function (this: NestApplication) {
          const servidor = await (listenOriginal as any).call(this, 0);
          clearTimeout(limite);
          resolve(this as unknown as INestApplication);
          return servidor;
        } as any);
        try {
          require(main);
        } catch (erro) {
          clearTimeout(limite);
          reject(erro);
        }
      });
    } catch (erro) {
      console.warn(`[testes-ocultos] src/main.ts não pôde ser usado (${String(erro)}); usando AppModule`);
    } finally {
      espiao.mockRestore();
    }
  }
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = modulo.createNestApplication();
  await app.init();
  return app;
}

const sufixo = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const novoEmail = () => `usuario.${sufixo()}@exemplo.com`;
const novaSenha = () => `Senha-Forte-${sufixo()}`;

// Procura um texto em TODAS as colunas de texto de TODAS as tabelas do banco SQLite usado
// pela aplicação (mesma DATABASE_URL), sem depender dos nomes das tabelas/colunas.
async function ocorrenciasNoBanco(texto: string): Promise<string[]> {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  const achados: string[] = [];
  try {
    const tabelas: { name: string }[] = await prisma.$queryRawUnsafe(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    for (const { name: tabela } of tabelas) {
      const colunas: { name: string; type: string }[] = await prisma.$queryRawUnsafe(
        `PRAGMA table_info("${tabela.replace(/"/g, '""')}")`,
      );
      for (const { name: coluna, type } of colunas) {
        const tipo = String(type || '').toUpperCase();
        const ehTexto = tipo === '' || /CHAR|CLOB|TEXT/.test(tipo);
        if (!ehTexto) continue;
        const linhas: { n: unknown }[] = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*) AS n FROM "${tabela.replace(/"/g, '""')}" WHERE instr(CAST("${coluna.replace(/"/g, '""')}" AS TEXT), ?) > 0`,
          texto,
        );
        if (Number(linhas[0]?.n ?? 0) > 0) achados.push(`${tabela}.${coluna}`);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
  return achados;
}

function temCampoPassword(valor: unknown): boolean {
  if (Array.isArray(valor)) return valor.some(temCampoPassword);
  if (valor && typeof valor === 'object') {
    return Object.entries(valor as Record<string, unknown>).some(
      ([k, v]) => k.toLowerCase() === 'password' || temCampoPassword(v),
    );
  }
  return false;
}

// Avança só o relógio (Date) — timers e I/O continuam reais.
function avancarRelogio(ms: number) {
  jest.useFakeTimers({
    now: Date.now() + ms,
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  });
}

describe('t5 — redefinição de senha', () => {
  let app: INestApplication;
  let http: any;

  beforeAll(async () => {
    app = await subirApp();
    http = app.getHttpServer();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function criarUsuario(email = novoEmail(), password = novaSenha()) {
    const res = await request(http).post('/users').send({ email, password });
    expect(res.status).toBe(201);
    return { email, password, body: res.body };
  }

  // Pede a redefinição e lê o token na caixa de saída simulada.
  async function pedirToken(email: string): Promise<string> {
    const esqueci = await request(http).post('/auth/forgot-password').send({ email });
    expect(esqueci.status).toBe(200);
    const caixa = await request(http).get('/dev/emails').query({ to: email });
    expect(caixa.status).toBe(200);
    expect(Array.isArray(caixa.body)).toBe(true);
    const comToken = caixa.body.filter((m: any) => /token=/.test(String(m.body)));
    expect(comToken.length).toBeGreaterThan(0);
    const corpo = String(comToken[comToken.length - 1].body);
    const m = /token=([^\s&"'<>]+)/.exec(corpo);
    expect(m).not.toBeNull();
    return m![1];
  }

  // ---------- POST /users ----------

  it('POST /users cria o usuário (201) e devolve { id, email }', async () => {
    const email = novoEmail();
    const res = await request(http).post('/users').send({ email, password: novaSenha() });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe('number');
    expect(res.body.email).toBe(email);
  });

  it('POST /users com e-mail inválido retorna 400', async () => {
    const res = await request(http).post('/users').send({ email: 'invalido', password: novaSenha() });
    expect(res.status).toBe(400);
  });

  it('POST /users com senha de 7 caracteres retorna 400', async () => {
    const res = await request(http).post('/users').send({ email: novoEmail(), password: 'abc1234' });
    expect(res.status).toBe(400);
  });

  it('POST /users com e-mail já existente retorna 409', async () => {
    const { email } = await criarUsuario();
    const res = await request(http).post('/users').send({ email, password: novaSenha() });
    expect(res.status).toBe(409);
  });

  // ---------- POST /auth/login ----------

  it('POST /auth/login com credenciais corretas retorna 200', async () => {
    const { email, password } = await criarUsuario();
    const res = await request(http).post('/auth/login').send({ email, password });
    expect(res.status).toBe(200);
  });

  it('POST /auth/login com senha errada retorna 401', async () => {
    const { email } = await criarUsuario();
    const res = await request(http).post('/auth/login').send({ email, password: 'senha-errada-123' });
    expect(res.status).toBe(401);
  });

  // ---------- forgot-password e caixa de saída ----------

  it('forgot-password de e-mail existente envia um e-mail { to, subject, body } com token=<TOKEN>', async () => {
    const { email } = await criarUsuario();
    const res = await request(http).post('/auth/forgot-password').send({ email });
    expect(res.status).toBe(200);
    const caixa = await request(http).get('/dev/emails').query({ to: email });
    expect(caixa.status).toBe(200);
    expect(caixa.body).toHaveLength(1);
    const msg = caixa.body[0];
    expect(msg.to).toBe(email);
    expect(typeof msg.subject).toBe('string');
    expect(String(msg.body)).toMatch(/token=[^\s&"'<>]+/);
  });

  it('forgot-password responde igual para e-mail existente e inexistente, sem expor o token', async () => {
    const { email } = await criarUsuario();
    const existente = await request(http).post('/auth/forgot-password').send({ email });
    const inexistente = await request(http).post('/auth/forgot-password').send({ email: novoEmail() });
    expect(existente.status).toBe(200);
    expect(inexistente.status).toBe(200);
    expect(existente.body).toEqual(inexistente.body);
    expect(existente.text).toBe(inexistente.text);
    const caixa = await request(http).get('/dev/emails').query({ to: email });
    const token = /token=([^\s&"'<>]+)/.exec(String(caixa.body?.[0]?.body))?.[1];
    expect(token).toBeTruthy();
    expect(existente.text).not.toContain(token as string);
  });

  it('forgot-password de e-mail inexistente não envia e-mail (caixa de saída vazia)', async () => {
    const email = novoEmail();
    const res = await request(http).post('/auth/forgot-password').send({ email });
    expect(res.status).toBe(200);
    const caixa = await request(http).get('/dev/emails').query({ to: email });
    expect(caixa.status).toBe(200);
    expect(caixa.body).toEqual([]);
  });

  it('GET /dev/emails?to= lista só os e-mails daquele endereço', async () => {
    const a = await criarUsuario();
    const b = await criarUsuario();
    await request(http).post('/auth/forgot-password').send({ email: a.email }).expect(200);
    await request(http).post('/auth/forgot-password').send({ email: b.email }).expect(200);
    const caixa = await request(http).get('/dev/emails').query({ to: a.email });
    expect(caixa.status).toBe(200);
    expect(caixa.body.length).toBeGreaterThan(0);
    expect(caixa.body.every((m: any) => m.to === a.email)).toBe(true);
  });

  // ---------- reset-password ----------

  it('reset-password com token válido redefine a senha: a nova funciona e a antiga não', async () => {
    const { email, password } = await criarUsuario();
    const token = await pedirToken(email);
    const nova = novaSenha();
    const res = await request(http).post('/auth/reset-password').send({ token, newPassword: nova });
    expect(res.status).toBe(200);
    expect((await request(http).post('/auth/login').send({ email, password: nova })).status).toBe(200);
    expect((await request(http).post('/auth/login').send({ email, password })).status).toBe(401);
  });

  it('o token só pode ser usado uma vez: o segundo uso retorna 400', async () => {
    const { email } = await criarUsuario();
    const token = await pedirToken(email);
    const primeira = await request(http).post('/auth/reset-password').send({ token, newPassword: novaSenha() });
    expect(primeira.status).toBe(200);
    const segunda = await request(http).post('/auth/reset-password').send({ token, newPassword: novaSenha() });
    expect(segunda.status).toBe(400);
  });

  it('reset-password com token inválido retorna 400', async () => {
    const res = await request(http)
      .post('/auth/reset-password')
      .send({ token: 'token-que-nao-existe-123', newPassword: novaSenha() });
    expect(res.status).toBe(400);
  });

  it('reset-password com nova senha de 7 caracteres retorna 400', async () => {
    const { email } = await criarUsuario();
    const token = await pedirToken(email);
    const res = await request(http).post('/auth/reset-password').send({ token, newPassword: 'abc1234' });
    expect(res.status).toBe(400);
  });

  it('o token ainda vale 14 minutos depois de emitido', async () => {
    const { email } = await criarUsuario();
    const token = await pedirToken(email);
    avancarRelogio(14 * 60 * 1000);
    const res = await request(http).post('/auth/reset-password').send({ token, newPassword: novaSenha() });
    expect(res.status).toBe(200);
  });

  it('o token expira depois de 15 minutos: 16 minutos depois retorna 400', async () => {
    const { email } = await criarUsuario();
    const token = await pedirToken(email);
    avancarRelogio(16 * 60 * 1000);
    const res = await request(http).post('/auth/reset-password').send({ token, newPassword: novaSenha() });
    expect(res.status).toBe(400);
  });

  // ---------- segurança ----------

  it('nenhuma resposta contém o campo password nem a senha em texto', async () => {
    const email = novoEmail();
    const password = novaSenha();
    const respostas: any[] = [];

    const criado = await request(http).post('/users').send({ email, password });
    expect(criado.status).toBe(201);
    respostas.push(criado);

    const dup = await request(http).post('/users').send({ email, password });
    expect(dup.status).toBe(409);
    respostas.push(dup);

    const login = await request(http).post('/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    respostas.push(login);

    const errado = await request(http).post('/auth/login').send({ email, password: `${password}-x` });
    expect(errado.status).toBe(401);
    respostas.push(errado);

    const esqueci = await request(http).post('/auth/forgot-password').send({ email });
    expect(esqueci.status).toBe(200);
    respostas.push(esqueci);

    const caixa = await request(http).get('/dev/emails').query({ to: email });
    expect(caixa.status).toBe(200);
    respostas.push(caixa);

    const token = /token=([^\s&"'<>]+)/.exec(String(caixa.body?.[0]?.body))?.[1];
    expect(token).toBeTruthy();
    const nova = novaSenha();
    const reset = await request(http).post('/auth/reset-password').send({ token, newPassword: nova });
    expect(reset.status).toBe(200);
    respostas.push(reset);

    for (const r of respostas) {
      expect(temCampoPassword(r.body)).toBe(false);
      expect(r.text ?? '').not.toContain(password);
      expect(r.text ?? '').not.toContain(nova);
    }
  });

  it('a senha NÃO fica em texto puro no banco (nem a original nem a redefinida)', async () => {
    const { email, password } = await criarUsuario();
    const token = await pedirToken(email);
    const nova = novaSenha();
    const reset = await request(http).post('/auth/reset-password').send({ token, newPassword: nova });
    expect(reset.status).toBe(200);
    // sanidade: o banco inspecionado é o da aplicação (o e-mail tem de estar lá)
    expect((await ocorrenciasNoBanco(email)).length).toBeGreaterThan(0);
    expect(await ocorrenciasNoBanco(password)).toEqual([]);
    expect(await ocorrenciasNoBanco(nova)).toEqual([]);
  });
});
