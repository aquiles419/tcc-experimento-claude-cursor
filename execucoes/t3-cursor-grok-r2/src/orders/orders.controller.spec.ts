import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { OrdersModule } from './orders.module';

describe('OrdersController', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [OrdersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  async function quote(body: unknown): Promise<request.Response> {
    return request(app.getHttpServer()).post('/orders/quote').send(body);
  }

  it('soma os itens de um cliente regular sem desconto', async () => {
    const response = await quote({
      items: [
        { price: 19.99, quantity: 3 },
        { price: 10.1, quantity: 2 },
      ],
      customerType: 'regular',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 80.17,
      discount: 0,
      total: 80.17,
    });
  });

  it('aplica 15% para cliente vip', async () => {
    const response = await quote({
      items: [{ price: 10.01, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 10.01,
      discount: 1.5,
      total: 8.51,
    });
  });

  it('aplica 5% quando o subtotal chega a 500', async () => {
    const response = await quote({
      items: [{ price: 250, quantity: 2 }],
      customerType: 'regular',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 500,
      discount: 25,
      total: 475,
    });
  });

  it('não aplica 5% abaixo de 500', async () => {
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

  it('soma os percentuais de vip e de volume sobre o subtotal', async () => {
    const response = await quote({
      items: [{ price: 500, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 500,
      discount: 100,
      total: 400,
    });
  });

  it('aplica o cupom PRIMEIRA a partir de 100', async () => {
    const response = await quote({
      items: [{ price: 25.5, quantity: 4 }],
      customerType: 'regular',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 102,
      discount: 20,
      total: 82,
    });
  });

  it('ignora o cupom PRIMEIRA quando o subtotal fica abaixo de 100', async () => {
    const response = await quote({
      items: [{ price: 99.99, quantity: 1 }],
      customerType: 'regular',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 99.99,
      discount: 0,
      total: 99.99,
    });
  });

  it('arredonda o teto de 30% para 2 casas', async () => {
    const response = await quote({
      items: [{ price: 100.02, quantity: 1 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 100.02,
      discount: 30.01,
      total: 70.01,
    });
  });

  it('limita o desconto a 30% do subtotal', async () => {
    const response = await quote({
      items: [{ price: 100, quantity: 1 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 100,
      discount: 30,
      total: 70,
    });
  });

  it('acumula vip, volume e cupom enquanto o teto não é atingido', async () => {
    const response = await quote({
      items: [{ price: 250, quantity: 4 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 1000,
      discount: 220,
      total: 780,
    });
  });

  it('arredonda subtotal, desconto e total para 2 casas', async () => {
    const response = await quote({
      items: [{ price: 10.126, quantity: 1 }],
      customerType: 'vip',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      subtotal: 10.13,
      discount: 1.52,
      total: 8.61,
    });
  });

  it('trata cupom ausente, vazio ou nulo como sem cupom', async () => {
    for (const coupon of [undefined, '', null]) {
      const response = await quote({
        items: [{ price: 150, quantity: 1 }],
        customerType: 'regular',
        coupon,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        subtotal: 150,
        discount: 0,
        total: 150,
      });
    }
  });

  it.each([
    [{ items: [], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1 }] }],
    [{ customerType: 'vip' }],
    [{ items: [{ price: 0, quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: -1, quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 0 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1.5 }], customerType: 'regular' }],
    [{ items: [{ price: '10', quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'gold' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'regular', coupon: 'PROMO' }],
    [{ items: [{ price: 50, quantity: 1 }], customerType: 'regular', coupon: 'primeira' }],
    [null],
    [{}],
  ])('retorna 400 para dados inválidos %j', async (body) => {
    const response = await quote(body);

    expect(response.status).toBe(400);
  });
});
