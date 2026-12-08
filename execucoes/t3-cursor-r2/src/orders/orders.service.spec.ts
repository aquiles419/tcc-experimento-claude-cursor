import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService.quote', () => {
  const service = new OrdersService();
  const body = (over: Record<string, unknown> = {}) => ({
    items: [{ price: 50, quantity: 1 }],
    customerType: 'regular',
    ...over,
  });

  it('cliente regular sem desconto', () => {
    expect(service.quote(body())).toEqual({
      subtotal: 50,
      discount: 0,
      total: 50,
    });
  });

  it('vip ganha 15%', () => {
    expect(service.quote(body({ customerType: 'vip' }))).toEqual({
      subtotal: 50,
      discount: 7.5,
      total: 42.5,
    });
  });

  it('subtotal >= 500 ganha 5% adicional', () => {
    expect(
      service.quote(body({ items: [{ price: 250, quantity: 2 }] })),
    ).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it('cupom PRIMEIRA vale com subtotal >= 100', () => {
    expect(
      service.quote(
        body({ items: [{ price: 100, quantity: 1 }], coupon: 'PRIMEIRA' }),
      ),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
  });

  it('cupom PRIMEIRA é ignorado abaixo de 100', () => {
    expect(service.quote(body({ coupon: 'PRIMEIRA' }))).toEqual({
      subtotal: 50,
      discount: 0,
      total: 50,
    });
  });

  it('limita o desconto a 30%', () => {
    expect(
      service.quote(
        body({
          customerType: 'vip',
          coupon: 'PRIMEIRA',
          items: [{ price: 100, quantity: 5 }],
        }),
      ),
    ).toEqual({ subtotal: 500, discount: 120, total: 380 });
    expect(
      service.quote(
        body({
          customerType: 'vip',
          coupon: 'PRIMEIRA',
          items: [{ price: 100, quantity: 1 }],
        }),
      ),
    ).toEqual({ subtotal: 100, discount: 30, total: 70 });
  });

  it('arredonda para 2 casas', () => {
    expect(
      service.quote(
        body({ customerType: 'vip', items: [{ price: 0.99, quantity: 3 }] }),
      ),
    ).toEqual({ subtotal: 2.97, discount: 0.45, total: 2.52 });
  });

  it.each([
    [{ items: [] }],
    [{ items: undefined }],
    [{ items: [{ price: 0, quantity: 1 }] }],
    [{ items: [{ price: -1, quantity: 1 }] }],
    [{ items: [{ price: '10', quantity: 1 }] }],
    [{ items: [{ price: 10, quantity: 0 }] }],
    [{ items: [{ price: 10, quantity: 1.5 }] }],
    [{ customerType: 'gold' }],
    [{ customerType: undefined }],
    [{ coupon: 'OUTRO' }],
    [{ coupon: 123 }],
  ])('rejeita dados inválidos %j', (over) => {
    expect(() => service.quote(body(over))).toThrow(BadRequestException);
  });

  it('rejeita corpo inválido', () => {
    expect(() => service.quote(undefined)).toThrow(BadRequestException);
  });
});
