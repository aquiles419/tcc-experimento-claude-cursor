import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { OrdersModule } from './orders.module';

describe('OrdersController', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [OrdersModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /orders/quote responde 200 com subtotal, discount e total', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders/quote')
      .send({
        items: [
          { price: 200, quantity: 1 },
          { price: 25, quantity: 2 },
        ],
        customerType: 'vip',
        coupon: 'PRIMEIRA',
      })
      .expect(200);

    expect(response.body).toEqual({
      subtotal: 250,
      discount: 57.5,
      total: 192.5,
    });
  });

  it('POST /orders/quote responde 400 quando o cupom é inválido', async () => {
    await request(app.getHttpServer())
      .post('/orders/quote')
      .send({
        items: [{ price: 120, quantity: 1 }],
        customerType: 'regular',
        coupon: 'DESCONTO',
      })
      .expect(400);
  });

  it('POST /orders/quote responde 400 quando não há itens', async () => {
    await request(app.getHttpServer())
      .post('/orders/quote')
      .send({
        items: [],
        customerType: 'regular',
      })
      .expect(400);
  });
});
