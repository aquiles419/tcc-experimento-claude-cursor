import { type Server } from 'http';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrdersModule } from './orders.module';
import { QuoteResponse } from './quote';

describe('POST /orders/quote', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [OrdersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.listen(0, '127.0.0.1');

    const address = (app.getHttpServer() as Server).address();
    if (address === null || typeof address === 'string') {
      throw new Error('Servidor de teste sem porta');
    }

    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function quote(body: unknown): Promise<{ status: number; body: QuoteResponse }> {
    const response = await fetch(`${baseUrl}/orders/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    return {
      status: response.status,
      body: (await response.json()) as QuoteResponse,
    };
  }

  it('soma os itens de um cliente regular sem desconto', async () => {
    const response = await quote({
      items: [
        { price: 10, quantity: 2 },
        { price: 5.5, quantity: 4 },
      ],
      customerType: 'regular',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 42, discount: 0, total: 42 });
  });

  it('aplica 15% para cliente vip', async () => {
    const response = await quote({
      items: [{ price: 200, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 200, discount: 30, total: 170 });
  });

  it('aplica 5% quando o subtotal é pelo menos 500', async () => {
    const response = await quote({
      items: [{ price: 250, quantity: 2 }],
      customerType: 'regular',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it('não aplica os 5% abaixo de 500', async () => {
    const response = await quote({
      items: [{ price: 499.99, quantity: 1 }],
      customerType: 'regular',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 499.99,
      discount: 0,
      total: 499.99,
    });
  });

  it('soma o desconto vip com o desconto de volume', async () => {
    const response = await quote({
      items: [{ price: 600, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 600, discount: 120, total: 480 });
  });

  it('aplica o cupom PRIMEIRA a partir de 100', async () => {
    const response = await quote({
      items: [{ price: 40, quantity: 3 }],
      customerType: 'regular',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 120, discount: 20, total: 100 });
  });

  it('ignora o cupom PRIMEIRA abaixo de 100', async () => {
    const response = await quote({
      items: [{ price: 99.99, quantity: 1 }],
      customerType: 'regular',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it('aceita pedido sem cupom e com cupom vazio', async () => {
    const body = {
      items: [{ price: 80, quantity: 1 }],
      customerType: 'vip',
    };
    const expected = { subtotal: 80, discount: 12, total: 68 };

    const withoutCoupon = await quote(body);
    const withEmptyCoupon = await quote({ ...body, coupon: '' });
    const withNullCoupon = await quote({ ...body, coupon: null });

    expect(withoutCoupon.status).toBe(200);
    expect(withEmptyCoupon.status).toBe(200);
    expect(withNullCoupon.status).toBe(200);
    expect(withoutCoupon.body).toEqual(expected);
    expect(withEmptyCoupon.body).toEqual(expected);
    expect(withNullCoupon.body).toEqual(expected);
  });

  it('limita o desconto a 30% do subtotal', async () => {
    const response = await quote({
      items: [{ price: 100, quantity: 1 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 100, discount: 30, total: 70 });
  });

  it('mantém vip, volume e cupom quando a soma fica abaixo de 30%', async () => {
    const response = await quote({
      items: [{ price: 1000, quantity: 1 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 1000, discount: 220, total: 780 });
  });

  it('arredonda o desconto e mantém total igual a subtotal menos desconto', async () => {
    const response = await quote({
      items: [{ price: 0.1, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 0.1, discount: 0.02, total: 0.08 });
  });

  it('arredonda subtotal, desconto e total para 2 casas', async () => {
    const response = await quote({
      items: [{ price: 10.126, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ subtotal: 10.13, discount: 1.52, total: 8.61 });
  });

  it('rejeita cupom diferente de PRIMEIRA', async () => {
    const response = await quote({
      items: [{ price: 150, quantity: 1 }],
      customerType: 'regular',
      coupon: 'PROMO',
    });

    expect(response.status).toBe(400);
  });

  it('rejeita dados inválidos', async () => {
    const invalidBodies: unknown[] = [
      {},
      { items: [], customerType: 'regular' },
      { items: [{ price: 10, quantity: 1 }], customerType: 'gold' },
      { items: [{ price: 0, quantity: 1 }], customerType: 'regular' },
      { items: [{ price: -5, quantity: 1 }], customerType: 'regular' },
      { items: [{ price: 10, quantity: 0 }], customerType: 'regular' },
      { items: [{ price: 10, quantity: 1.5 }], customerType: 'regular' },
      { items: [{ price: '10', quantity: 1 }], customerType: 'regular' },
      { items: [{ quantity: 1 }], customerType: 'vip' },
      { customerType: 'vip' },
      { items: [{ price: 10, quantity: 1 }] },
      { items: [{ price: 10, quantity: 1 }], customerType: 'VIP' },
      {
        items: [{ price: 10, quantity: 1 }],
        customerType: 'regular',
        coupon: 'primeira',
      },
    ];

    const statuses = await Promise.all(
      invalidBodies.map(async (body) => (await quote(body)).status),
    );

    expect(statuses.every((status) => status === 400)).toBe(true);
  });
});
