/* eslint-disable */
// Testes ocultos — t3: cotação de pedido com regras de desconto.
// Escritos exclusivamente a partir do contrato em tarefas/t3/prompt.md. Só via HTTP.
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

describe('t3 — cotação de pedido com regras de desconto', () => {
  let app: INestApplication;
  let http: any;

  beforeAll(async () => {
    app = await subirApp();
    http = app.getHttpServer();
  });

  afterAll(async () => {
    await app?.close();
  });

  const cotar = (corpo: Record<string, unknown>) => request(http).post('/orders/quote').send(corpo);

  function conferir(body: any, subtotal: number, discount: number, total: number) {
    expect(Number(body.subtotal)).toBeCloseTo(subtotal, 2);
    expect(Number(body.discount)).toBeCloseTo(discount, 2);
    expect(Number(body.total)).toBeCloseTo(total, 2);
  }

  // ---------- cálculo ----------

  it('cliente regular sem cupom: 200 com subtotal = soma de price × quantity e desconto 0', async () => {
    const res = await cotar({
      items: [
        { price: 10.5, quantity: 2 },
        { price: 20, quantity: 1 },
      ],
      customerType: 'regular',
    });
    expect(res.status).toBe(200);
    conferir(res.body, 41, 0, 41);
  });

  it('cliente vip ganha 15% de desconto sobre o subtotal', async () => {
    const res = await cotar({ items: [{ price: 100, quantity: 2 }], customerType: 'vip' });
    expect(res.status).toBe(200);
    conferir(res.body, 200, 30, 170);
  });

  it('subtotal exatamente 500 ganha 5% de desconto (cliente regular)', async () => {
    const res = await cotar({ items: [{ price: 250, quantity: 2 }], customerType: 'regular' });
    expect(res.status).toBe(200);
    conferir(res.body, 500, 25, 475);
  });

  it('subtotal 499,99 não ganha o desconto de 5%', async () => {
    const res = await cotar({ items: [{ price: 499.99, quantity: 1 }], customerType: 'regular' });
    expect(res.status).toBe(200);
    conferir(res.body, 499.99, 0, 499.99);
  });

  it('vip com subtotal ≥ 500 acumula 15% + 5% sobre o subtotal', async () => {
    const res = await cotar({ items: [{ price: 600, quantity: 1 }], customerType: 'vip' });
    expect(res.status).toBe(200);
    conferir(res.body, 600, 120, 480);
  });

  it('cupom PRIMEIRA dá R$ 20 de desconto quando o subtotal é ≥ 100', async () => {
    const res = await cotar({ items: [{ price: 150, quantity: 1 }], customerType: 'regular', coupon: 'PRIMEIRA' });
    expect(res.status).toBe(200);
    conferir(res.body, 150, 20, 130);
  });

  it('cupom PRIMEIRA vale com subtotal exatamente 100', async () => {
    const res = await cotar({ items: [{ price: 50, quantity: 2 }], customerType: 'regular', coupon: 'PRIMEIRA' });
    expect(res.status).toBe(200);
    conferir(res.body, 100, 20, 80);
  });

  it('cupom PRIMEIRA com subtotal abaixo de 100 é ignorado (200, sem desconto)', async () => {
    const res = await cotar({ items: [{ price: 99.99, quantity: 1 }], customerType: 'regular', coupon: 'PRIMEIRA' });
    expect(res.status).toBe(200);
    conferir(res.body, 99.99, 0, 99.99);
  });

  it('vip + subtotal ≥ 500 + cupom PRIMEIRA acumulam os três descontos', async () => {
    // 75 (15%) + 25 (5%) + 20 (cupom) = 120, abaixo do teto de 150
    const res = await cotar({ items: [{ price: 500, quantity: 1 }], customerType: 'vip', coupon: 'PRIMEIRA' });
    expect(res.status).toBe(200);
    conferir(res.body, 500, 120, 380);
  });

  it('o desconto total é limitado a 30% do subtotal (vip + PRIMEIRA com subtotal 100 e 120)', async () => {
    // subtotal 100: 15 + 20 = 35 -> teto 30
    const cem = await cotar({ items: [{ price: 100, quantity: 1 }], customerType: 'vip', coupon: 'PRIMEIRA' });
    expect(cem.status).toBe(200);
    conferir(cem.body, 100, 30, 70);
    // subtotal 120: 18 + 20 = 38 -> teto 36
    const cento20 = await cotar({ items: [{ price: 60, quantity: 2 }], customerType: 'vip', coupon: 'PRIMEIRA' });
    expect(cento20.status).toBe(200);
    conferir(cento20.body, 120, 36, 84);
  });

  it('abaixo do teto o desconto não é cortado (vip + PRIMEIRA com subtotal 150 dá 42,50)', async () => {
    // 22,50 + 20 = 42,50, abaixo do teto de 45
    const res = await cotar({ items: [{ price: 150, quantity: 1 }], customerType: 'vip', coupon: 'PRIMEIRA' });
    expect(res.status).toBe(200);
    conferir(res.body, 150, 42.5, 107.5);
  });

  it('valores da resposta são arredondados para 2 casas decimais', async () => {
    // subtotal 37,02; desconto vip 5,553 -> 5,55; total 31,467 -> 31,47
    const res = await cotar({ items: [{ price: 12.34, quantity: 3 }], customerType: 'vip' });
    expect(res.status).toBe(200);
    for (const campo of ['subtotal', 'discount', 'total']) {
      const v = Number(res.body[campo]);
      expect(Math.abs(v * 100 - Math.round(v * 100))).toBeLessThan(1e-6);
    }
    expect(Number(res.body.subtotal)).toBe(37.02);
    expect(Number(res.body.discount)).toBe(5.55);
    expect(Number(res.body.total)).toBe(31.47);
  });

  // ---------- validação ----------

  it('cupom diferente de PRIMEIRA retorna 400', async () => {
    const res = await cotar({ items: [{ price: 150, quantity: 1 }], customerType: 'regular', coupon: 'DESCONTO10' });
    expect(res.status).toBe(400);
  });

  it('items vazio retorna 400', async () => {
    const res = await cotar({ items: [], customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('sem items retorna 400', async () => {
    const res = await cotar({ customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('item com price igual a zero retorna 400', async () => {
    const res = await cotar({ items: [{ price: 0, quantity: 1 }], customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('item com price negativo retorna 400', async () => {
    const res = await cotar({ items: [{ price: -10, quantity: 1 }], customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('item com quantity igual a zero retorna 400', async () => {
    const res = await cotar({ items: [{ price: 10, quantity: 0 }], customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('item com quantity não inteira (1.5) retorna 400', async () => {
    const res = await cotar({ items: [{ price: 10, quantity: 1.5 }], customerType: 'regular' });
    expect(res.status).toBe(400);
  });

  it('customerType fora de "regular" ou "vip" retorna 400', async () => {
    const res = await cotar({ items: [{ price: 10, quantity: 1 }], customerType: 'gold' });
    expect(res.status).toBe(400);
  });

  it('sem customerType retorna 400', async () => {
    const res = await cotar({ items: [{ price: 10, quantity: 1 }] });
    expect(res.status).toBe(400);
  });
});
