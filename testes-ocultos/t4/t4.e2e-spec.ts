/* eslint-disable */
// Testes ocultos — t4: cadastro e listagem de produtos com busca, filtros, ordenação e paginação.
// Escritos exclusivamente a partir do contrato em tarefas/t4/prompt.md. Só via HTTP.
// Isolamento: cada teste usa uma categoria (ou termo de busca) exclusiva, gerada na hora.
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
const novaCategoria = () => `cat-${sufixo()}`;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('t4 — listagem de produtos com busca, filtros, ordenação e paginação', () => {
  let app: INestApplication;
  let http: any;

  beforeAll(async () => {
    app = await subirApp();
    http = app.getHttpServer();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function criar(name: string, category: string, price: number) {
    const res = await request(http).post('/products').send({ name, category, price });
    expect(res.status).toBe(201);
    return res.body;
  }

  const listar = (query: Record<string, string | number>) => request(http).get('/products').query(query);

  // ---------- POST /products ----------

  it('POST /products cria um produto (201) com id, name, category, price e createdAt', async () => {
    const categoria = novaCategoria();
    const res = await request(http).post('/products').send({ name: 'Cadeira', category: categoria, price: 299.9 });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe('number');
    expect(res.body.name).toBe('Cadeira');
    expect(res.body.category).toBe(categoria);
    expect(Number(res.body.price)).toBeCloseTo(299.9, 5);
    expect(Number.isNaN(Date.parse(res.body.createdAt))).toBe(false);
  });

  it('POST /products sem name retorna 400', async () => {
    const res = await request(http).post('/products').send({ category: novaCategoria(), price: 10 });
    expect(res.status).toBe(400);
  });

  it('POST /products sem category retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: 'Mesa', price: 10 });
    expect(res.status).toBe(400);
  });

  it('POST /products com price igual a zero retorna 400', async () => {
    const res = await request(http).post('/products').send({ name: 'Mesa', category: novaCategoria(), price: 0 });
    expect(res.status).toBe(400);
  });

  // ---------- GET /products: formato e padrões ----------

  it('GET /products sem parâmetros retorna 200 com { data, total, page: 1, limit: 10, totalPages }', async () => {
    await criar('Produto qualquer', novaCategoria(), 10);
    const res = await request(http).get('/products');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(Number(res.body.page)).toBe(1);
    expect(Number(res.body.limit)).toBe(10);
    expect(Number(res.body.total)).toBeGreaterThanOrEqual(1);
    expect(res.body.data.length).toBeLessThanOrEqual(10);
    expect(Number(res.body.totalPages)).toBe(Math.ceil(Number(res.body.total) / 10));
  });

  // ---------- filtros ----------

  it('category filtra pela categoria exata (não por prefixo ou trecho)', async () => {
    const categoria = novaCategoria();
    await criar('A', categoria, 10);
    await criar('B', categoria, 20);
    await criar('C', `${categoria}-outra`, 30);
    const res = await listar({ category: categoria });
    expect(res.status).toBe(200);
    expect(Number(res.body.total)).toBe(2);
    expect(res.body.data.every((p: any) => p.category === categoria)).toBe(true);
  });

  it('search busca no name sem diferenciar maiúsculas de minúsculas', async () => {
    const termo = `zq${Math.random().toString(36).slice(2, 10).replace(/[^a-z]/g, 'x')}`;
    const categoria = novaCategoria();
    await criar(`Cadeira ${termo} gamer`, categoria, 10);
    await criar(`cadeira ${termo.toUpperCase()} simples`, categoria, 20);
    await criar('Mesa sem o termo', categoria, 30);
    const res = await listar({ search: termo.toUpperCase() });
    expect(res.status).toBe(200);
    expect(Number(res.body.total)).toBe(2);
    expect(res.body.data).toHaveLength(2);
  });

  it('minPrice e maxPrice filtram a faixa de preço de forma inclusiva', async () => {
    const categoria = novaCategoria();
    for (const preco of [10, 20, 30, 40]) await criar(`P${preco}`, categoria, preco);
    const res = await listar({ category: categoria, minPrice: 20, maxPrice: 30 });
    expect(res.status).toBe(200);
    expect(Number(res.body.total)).toBe(2);
    expect(res.body.data.map((p: any) => Number(p.price)).sort((a: number, b: number) => a - b)).toEqual([20, 30]);
  });

  // ---------- ordenação ----------

  it('sortBy=price&order=asc ordena pelo preço crescente', async () => {
    const categoria = novaCategoria();
    await criar('X', categoria, 30);
    await criar('Y', categoria, 10);
    await criar('Z', categoria, 20);
    const res = await listar({ category: categoria, sortBy: 'price', order: 'asc' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((p: any) => Number(p.price))).toEqual([10, 20, 30]);
  });

  it('sortBy=name&order=desc ordena pelo nome decrescente', async () => {
    const categoria = novaCategoria();
    await criar('banana', categoria, 1);
    await criar('cereja', categoria, 1);
    await criar('abacaxi', categoria, 1);
    const res = await listar({ category: categoria, sortBy: 'name', order: 'desc' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((p: any) => p.name)).toEqual(['cereja', 'banana', 'abacaxi']);
  });

  it('sem sortBy/order, ordena por createdAt decrescente (mais recente primeiro)', async () => {
    const categoria = novaCategoria();
    await criar('primeiro', categoria, 1);
    await esperar(15);
    await criar('segundo', categoria, 1);
    await esperar(15);
    await criar('terceiro', categoria, 1);
    const res = await listar({ category: categoria });
    expect(res.status).toBe(200);
    expect(res.body.data.map((p: any) => p.name)).toEqual(['terceiro', 'segundo', 'primeiro']);
  });

  // ---------- paginação ----------

  it('page e limit paginam os resultados (página 2 de 15 itens com limit 10 traz 5)', async () => {
    const categoria = novaCategoria();
    for (let i = 1; i <= 15; i++) await criar(`Item ${String(i).padStart(2, '0')}`, categoria, i);
    const res = await listar({ category: categoria, page: 2, limit: 10, sortBy: 'price', order: 'asc' });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.data.map((p: any) => Number(p.price))).toEqual([11, 12, 13, 14, 15]);
    expect(Number(res.body.page)).toBe(2);
    expect(Number(res.body.limit)).toBe(10);
  });

  it('total conta todos os produtos filtrados (todas as páginas) e totalPages acompanha o limit', async () => {
    const categoria = novaCategoria();
    for (let i = 1; i <= 5; i++) await criar(`Item ${i}`, categoria, i);
    const res = await listar({ category: categoria, limit: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(Number(res.body.total)).toBe(5);
    expect(Number(res.body.totalPages)).toBe(3);
  });

  it('limit=100 é aceito', async () => {
    const res = await listar({ category: novaCategoria(), limit: 100 });
    expect(res.status).toBe(200);
    expect(Number(res.body.limit)).toBe(100);
  });

  // ---------- parâmetros inválidos ----------

  it('limit maior que 100 retorna 400', async () => {
    const res = await listar({ limit: 101 });
    expect(res.status).toBe(400);
  });

  it('limit menor que 1 retorna 400', async () => {
    const res = await listar({ limit: 0 });
    expect(res.status).toBe(400);
  });

  it('page menor que 1 retorna 400', async () => {
    const res = await listar({ page: 0 });
    expect(res.status).toBe(400);
  });

  it('sortBy fora das opções (name, price, createdAt) retorna 400', async () => {
    const res = await listar({ sortBy: 'category' });
    expect(res.status).toBe(400);
  });

  it('order fora das opções (asc, desc) retorna 400', async () => {
    const res = await listar({ order: 'up' });
    expect(res.status).toBe(400);
  });

  it('minPrice não numérico retorna 400', async () => {
    const res = await listar({ minPrice: 'barato' });
    expect(res.status).toBe(400);
  });

  it('maxPrice não numérico retorna 400', async () => {
    const res = await listar({ maxPrice: 'caro' });
    expect(res.status).toBe(400);
  });
});
