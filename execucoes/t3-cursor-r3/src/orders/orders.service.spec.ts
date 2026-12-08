import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  const service = new OrdersService();
  const run = (body: unknown) => service.quote(service.parseQuoteRequest(body));

  it('regular sem desconto', () => {
    expect(
      run({ items: [{ price: 10, quantity: 2 }], customerType: 'regular' }),
    ).toEqual({ subtotal: 20, discount: 0, total: 20 });
  });

  it('vip aplica 15%', () => {
    expect(
      run({ items: [{ price: 100, quantity: 1 }], customerType: 'vip' }),
    ).toEqual({ subtotal: 100, discount: 15, total: 85 });
  });

  it('subtotal >= 500 aplica mais 5%', () => {
    expect(
      run({ items: [{ price: 250, quantity: 2 }], customerType: 'regular' }),
    ).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it('cupom PRIMEIRA vale com subtotal >= 100', () => {
    expect(
      run({
        items: [{ price: 100, quantity: 1 }],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
  });

  it('cupom PRIMEIRA é ignorado com subtotal < 100', () => {
    expect(
      run({
        items: [{ price: 99.99, quantity: 1 }],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it('limita desconto a 30%', () => {
    // vip 15% + 5% + 20 fixo = 20% + 20 > 30% de 100? subtotal 100: 15+20=35 -> 30
    expect(
      run({
        items: [{ price: 100, quantity: 1 }],
        customerType: 'vip',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 100, discount: 30, total: 70 });
  });

  it('arredonda para 2 casas', () => {
    expect(
      run({ items: [{ price: 33.33, quantity: 3 }], customerType: 'vip' }),
    ).toEqual({ subtotal: 99.99, discount: 15, total: 84.99 });
  });

  it.each([
    [null],
    [{}],
    [{ items: [], customerType: 'regular' }],
    [{ items: [{ price: 0, quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1.5 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 0 }], customerType: 'regular' }],
    [{ items: [{ price: '10', quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'gold' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'regular', coupon: 1 }],
    [
      {
        items: [{ price: 10, quantity: 1 }],
        customerType: 'regular',
        coupon: 'OUTRO',
      },
    ],
  ])('retorna 400 para %j', (body) => {
    expect(() => run(body)).toThrow(BadRequestException);
  });
});
