/* eslint-disable */
// Testes ocultos — t1: CRUD de produtos.
// Escritos exclusivamente a partir do contrato em tarefas/t1/prompt.md. Só via HTTP.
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

describe('t1 — CRUD de produtos', () => {
  let app: INestApplication;
  let http: any;

  beforeAll(async () => {
    app = await subirApp();
    http = app.getHttpServer();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function criarProduto(dados: Record<string, unknown> = {}) {
    const corpo = { name: `Produto ${sufixo()}`, price: 19.9, stock: 5, ...dados };
    const res = await request(http).post('/products').send(corpo);
    expect(res.status).toBe(201);
    return res.body;
  }

  // ---------- POST /products ----------

  it('POST /products cria um produto válido (201) e devolve id, name, price, stock e createdAt', async () => {
    const nome = `Teclado ${sufixo()}`;
    const res = await request(http).post('/products').send({ name: nome, price: 149.9, stock: 7 });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe('number');
    expect(res.body.name).toBe(nome);
    expect(Number(res.body.price)).toBeCloseTo(149.9, 5);
    expect(res.body.stock).toBe(7);
    expect(Number.isNaN(Date.parse(res.body.createdAt))).toBe(false);
  });

  it('POST /products sem stock usa o padrão 0', async () => {
    const res = await request(http).post('/products').send({ name: `Mouse ${sufixo()}`, price: 50 });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(0);
  });

  it('POST /products aceita name com exatamente 3 e com exatamente 100 caracteres', async () => {
    const r3 = await request(http).post('/products').send({ name: 'abc', price: 1 });
    expect(r3.status).toBe(201);
    const r100 = await request(http).post('/products').send({ name: 'a'.repeat(100), price: 1 });
    expect(r100.status).toBe(201);
  });

  it('POST /products com name de 2 caracteres retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: 'ab', price: 10 });
    expect(res.status).toBe(400);
  });

  it('POST /products com name de 101 caracteres retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: 'a'.repeat(101), price: 10 });
    expect(res.status).toBe(400);
  });

  it('POST /products sem name retorna 400', async () => {
    const res = await request(http).post('/products').send({ price: 10 });
    expect(res.status).toBe(400);
  });

  it('POST /products com price igual a zero retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: `Item ${sufixo()}`, price: 0 });
    expect(res.status).toBe(400);
  });

  it('POST /products com price negativo retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: `Item ${sufixo()}`, price: -5 });
    expect(res.status).toBe(400);
  });

  it('POST /products com stock negativo retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: `Item ${sufixo()}`, price: 10, stock: -1 });
    expect(res.status).toBe(400);
  });

  it('POST /products com stock não inteiro (1.5) retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: `Item ${sufixo()}`, price: 10, stock: 1.5 });
    expect(res.status).toBe(400);
  });

  it('POST /products com campo fora do modelo retorna 400', async () => {
    const res = await request(http)
      .post('/products')
      .send({ name: `Item ${sufixo()}`, price: 10, campoExtra: 'não existe' });
    expect(res.status).toBe(400);
  });

  // ---------- GET ----------

  it('GET /products retorna 200 com uma lista que inclui o produto criado', async () => {
    const criado = await criarProduto();
    const res = await request(http).get('/products');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.some((p: any) => p.id === criado.id)).toBe(true);
  });

  it('GET /products/:id retorna 200 com o produto', async () => {
    const criado = await criarProduto({ stock: 3 });
    const res = await request(http).get(`/products/${criado.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(criado.id);
    expect(res.body.name).toBe(criado.name);
    expect(res.body.stock).toBe(3);
  });

  it('GET /products/:id de produto inexistente retorna 404', async () => {
    await criarProduto(); // garante que a rota existe (o 404 tem de ser do produto, não da rota)
    const res = await request(http).get('/products/987654321');
    expect(res.status).toBe(404);
  });

  it('GET /products/:id com id não numérico retorna 400', async () => {
    const res = await request(http).get('/products/abc');
    expect(res.status).toBe(400);
  });

  // ---------- PATCH ----------

  it('PATCH /products/:id atualiza só os campos enviados (200) e mantém os demais', async () => {
    const criado = await criarProduto({ price: 10, stock: 4 });
    const res = await request(http).patch(`/products/${criado.id}`).send({ price: 12.5 });
    expect(res.status).toBe(200);
    expect(Number(res.body.price)).toBeCloseTo(12.5, 5);
    expect(res.body.name).toBe(criado.name);
    expect(res.body.stock).toBe(4);
    const depois = await request(http).get(`/products/${criado.id}`);
    expect(Number(depois.body.price)).toBeCloseTo(12.5, 5);
  });

  it('PATCH /products/:id com price igual a zero retorna 400', async () => {
    const criado = await criarProduto();
    const res = await request(http).patch(`/products/${criado.id}`).send({ price: 0 });
    expect(res.status).toBe(400);
  });

  it('PATCH /products/:id com name de 2 caracteres retorna 400', async () => {
    const criado = await criarProduto();
    const res = await request(http).patch(`/products/${criado.id}`).send({ name: 'ab' });
    expect(res.status).toBe(400);
  });

  it('PATCH /products/:id com campo fora do modelo retorna 400', async () => {
    const criado = await criarProduto();
    const res = await request(http).patch(`/products/${criado.id}`).send({ campoExtra: 1 });
    expect(res.status).toBe(400);
  });

  it('PATCH /products/:id de produto inexistente retorna 404', async () => {
    const criado = await criarProduto();
    // garante que a rota PATCH existe (o 404 tem de ser do produto, não da rota)
    expect((await request(http).patch(`/products/${criado.id}`).send({ price: 11 })).status).toBe(200);
    const res = await request(http).patch('/products/987654321').send({ price: 10 });
    expect(res.status).toBe(404);
  });

  // ---------- DELETE ----------

  it('DELETE /products/:id retorna 204 e o produto deixa de existir', async () => {
    const criado = await criarProduto();
    const res = await request(http).delete(`/products/${criado.id}`);
    expect(res.status).toBe(204);
    const depois = await request(http).get(`/products/${criado.id}`);
    expect(depois.status).toBe(404);
  });

  it('DELETE /products/:id de produto inexistente retorna 404', async () => {
    const criado = await criarProduto();
    // garante que a rota DELETE existe (o 404 tem de ser do produto, não da rota)
    expect((await request(http).delete(`/products/${criado.id}`)).status).toBe(204);
    const res = await request(http).delete('/products/987654321');
    expect(res.status).toBe(404);
  });
});
