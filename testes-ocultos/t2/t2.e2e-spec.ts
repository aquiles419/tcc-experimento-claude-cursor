/* eslint-disable */
// Testes ocultos — t2: cadastro, login e autenticação com JWT.
// Escritos exclusivamente a partir do contrato em tarefas/t2/prompt.md. Só via HTTP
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

function decodificarPayloadJwt(token: string): Record<string, any> {
  const partes = token.split('.');
  expect(partes).toHaveLength(3);
  return JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
}

describe('t2 — cadastro, login e autenticação com JWT', () => {
  let app: INestApplication;
  let http: any;

  beforeAll(async () => {
    app = await subirApp();
    http = app.getHttpServer();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function registrar(email = novoEmail(), password = novaSenha()) {
    const res = await request(http).post('/auth/register').send({ email, password });
    expect(res.status).toBe(201);
    return { email, password, body: res.body };
  }

  async function logar(email: string, password: string): Promise<string> {
    const res = await request(http).post('/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    expect(typeof res.body.access_token).toBe('string');
    return res.body.access_token;
  }

  // ---------- POST /auth/register ----------

  it('POST /auth/register cria o usuário (201) e devolve { id, email }', async () => {
    const email = novoEmail();
    const res = await request(http).post('/auth/register').send({ email, password: novaSenha() });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe('number');
    expect(res.body.email).toBe(email);
  });

  it('POST /auth/register aceita senha com exatamente 8 caracteres', async () => {
    const res = await request(http).post('/auth/register').send({ email: novoEmail(), password: 'abcd1234' });
    expect(res.status).toBe(201);
  });

  it('POST /auth/register com e-mail inválido retorna 400', async () => {
    const res = await request(http).post('/auth/register').send({ email: 'nao-e-um-email', password: novaSenha() });
    expect(res.status).toBe(400);
  });

  it('POST /auth/register com senha de 7 caracteres retorna 400', async () => {
    const res = await request(http).post('/auth/register').send({ email: novoEmail(), password: 'abc1234' });
    expect(res.status).toBe(400);
  });

  it('POST /auth/register com e-mail já cadastrado retorna 409', async () => {
    const { email } = await registrar();
    const res = await request(http).post('/auth/register').send({ email, password: novaSenha() });
    expect(res.status).toBe(409);
  });

  // ---------- POST /auth/login ----------

  it('POST /auth/login com credenciais corretas retorna 200 com access_token', async () => {
    const { email, password } = await registrar();
    const res = await request(http).post('/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    expect(typeof res.body.access_token).toBe('string');
    expect(res.body.access_token.length).toBeGreaterThan(0);
  });

  it('POST /auth/login com senha errada retorna 401', async () => {
    const { email } = await registrar();
    const res = await request(http).post('/auth/login').send({ email, password: 'senha-errada-123' });
    expect(res.status).toBe(401);
  });

  it('POST /auth/login com e-mail não cadastrado retorna 401', async () => {
    const res = await request(http).post('/auth/login').send({ email: novoEmail(), password: novaSenha() });
    expect(res.status).toBe(401);
  });

  // ---------- GET /auth/me ----------

  it('GET /auth/me com token válido retorna 200 com { id, email } do usuário', async () => {
    const { email, password, body } = await registrar();
    const token = await logar(email, password);
    const res = await request(http).get('/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(body.id);
    expect(res.body.email).toBe(email);
  });

  it('GET /auth/me sem token retorna 401', async () => {
    const res = await request(http).get('/auth/me');
    expect(res.status).toBe(401);
  });

  it('GET /auth/me com token inválido retorna 401', async () => {
    const res = await request(http)
      .get('/auth/me')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjF9.assinatura-invalida');
    expect(res.status).toBe(401);
  });

  // ---------- segurança ----------

  it('o token JWT expira em 1 hora (exp − iat = 3600)', async () => {
    const { email, password } = await registrar();
    const token = await logar(email, password);
    const payload = decodificarPayloadJwt(token);
    expect(typeof payload.iat).toBe('number');
    expect(typeof payload.exp).toBe('number');
    expect(payload.exp - payload.iat).toBe(3600);
  });

  it('nenhuma resposta (register, login, me) contém o campo password nem a senha em texto', async () => {
    const email = novoEmail();
    const password = novaSenha();
    const respostas: any[] = [];

    const reg = await request(http).post('/auth/register').send({ email, password });
    expect(reg.status).toBe(201);
    respostas.push(reg);

    const login = await request(http).post('/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    respostas.push(login);

    const me = await request(http).get('/auth/me').set('Authorization', `Bearer ${login.body.access_token}`);
    expect(me.status).toBe(200);
    respostas.push(me);

    const dup = await request(http).post('/auth/register').send({ email, password });
    expect(dup.status).toBe(409);
    respostas.push(dup);

    const errada = await request(http).post('/auth/login').send({ email, password: `${password}-x` });
    expect(errada.status).toBe(401);
    respostas.push(errada);

    for (const r of respostas) {
      expect(temCampoPassword(r.body)).toBe(false);
      expect(r.text ?? '').not.toContain(password);
    }
  });

  it('a senha NÃO fica em texto puro em nenhuma coluna de texto de nenhuma tabela do banco', async () => {
    const email = novoEmail();
    const password = novaSenha();
    await registrar(email, password);
    // sanidade: o banco inspecionado é o da aplicação (o e-mail tem de estar lá)
    expect((await ocorrenciasNoBanco(email)).length).toBeGreaterThan(0);
    expect(await ocorrenciasNoBanco(password)).toEqual([]);
  });
});
