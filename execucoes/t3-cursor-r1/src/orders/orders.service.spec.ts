import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService.quote', () => {
  const service = new OrdersService();
  const item = (price: number, quantity = 1) => ({ price, quantity });

  it('cliente regular sem desconto', () => {
    expect(
      service.quote({ items: [item(10, 3)], customerType: 'regular' }),
    ).toEqual({ subtotal: 30, discount: 0, total: 30 });
  });

  it('vip ganha 15%', () => {
    expect(service.quote({ items: [item(100)], customerType: 'vip' })).toEqual({
      subtotal: 100,
      discount: 15,
      total: 85,
    });
  });

  it('subtotal >= 500 ganha 5%', () => {
    expect(
      service.quote({ items: [item(250, 2)], customerType: 'regular' }),
    ).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it('vip + 500 + cupom limitado a 30%', () => {
    expect(
      service.quote({
        items: [item(500)],
        customerType: 'vip',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 500, discount: 120, total: 380 });
  });

  it('cupom PRIMEIRA vale com subtotal >= 100 e é ignorado abaixo', () => {
    expect(
      service.quote({
        items: [item(100)],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
    expect(
      service.quote({
        items: [item(99.99)],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it('arredonda para 2 casas', () => {
    expect(
      service.quote({ items: [item(33.33, 3)], customerType: 'vip' }),
    ).toEqual({ subtotal: 99.99, discount: 15, total: 84.99 });
  });

  it.each([
    null,
    {},
    { items: [], customerType: 'regular' },
    { items: [item(10)], customerType: 'gold' },
    { items: [item(0)], customerType: 'regular' },
    { items: [item(-1)], customerType: 'regular' },
    { items: [item(10, 0)], customerType: 'regular' },
    { items: [item(10, 1.5)], customerType: 'regular' },
    { items: [{ price: '10', quantity: 1 }], customerType: 'regular' },
    { items: [item(10)], customerType: 'regular', coupon: 'OUTRO' },
    { items: [item(10)], customerType: 'regular', coupon: 5 },
  ])('retorna 400 para %j', (body) => {
    expect(() => service.quote(body)).toThrow(BadRequestException);
  });
});
