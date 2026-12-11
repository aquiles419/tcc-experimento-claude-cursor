import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  const service = new OrdersService();

  function quote(body: unknown) {
    return service.quote(body);
  }

  it('soma price × quantity no subtotal sem desconto', () => {
    expect(
      quote({
        items: [
          { price: 100, quantity: 2 },
          { price: 50.5, quantity: 1 },
        ],
        customerType: 'regular',
      }),
    ).toEqual({ subtotal: 250.5, discount: 0, total: 250.5 });
  });

  it('aplica 15% para cliente vip', () => {
    expect(
      quote({
        items: [{ price: 80, quantity: 1 }],
        customerType: 'vip',
      }),
    ).toEqual({ subtotal: 80, discount: 12, total: 68 });
  });

  it('aplica 5% quando o subtotal é de pelo menos 500', () => {
    expect(
      quote({
        items: [{ price: 250, quantity: 2 }],
        customerType: 'regular',
      }),
    ).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it('não aplica o desconto de volume abaixo de 500', () => {
    expect(
      quote({
        items: [{ price: 499.99, quantity: 1 }],
        customerType: 'regular',
      }),
    ).toEqual({ subtotal: 499.99, discount: 0, total: 499.99 });
  });

  it('soma 15% e 5% sobre o subtotal', () => {
    expect(
      quote({
        items: [{ price: 600, quantity: 1 }],
        customerType: 'vip',
      }),
    ).toEqual({ subtotal: 600, discount: 120, total: 480 });
  });

  it('aplica o cupom PRIMEIRA a partir de 100', () => {
    expect(
      quote({
        items: [{ price: 100, quantity: 1 }],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
  });

  it('ignora o cupom PRIMEIRA quando o subtotal é menor que 100', () => {
    expect(
      quote({
        items: [{ price: 99.99, quantity: 1 }],
        customerType: 'regular',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it('limita o desconto total a 30% do subtotal', () => {
    const result = quote({
      items: [{ price: 100, quantity: 1 }],
      customerType: 'vip',
      coupon: 'PRIMEIRA',
    });

    expect(result).toEqual({ subtotal: 100, discount: 30, total: 70 });
    expect(result.discount).toBeLessThanOrEqual(result.subtotal * 0.3);
  });

  it('mantém cupom e percentuais quando ainda cabem no teto', () => {
    expect(
      quote({
        items: [{ price: 500, quantity: 1 }],
        customerType: 'vip',
        coupon: 'PRIMEIRA',
      }),
    ).toEqual({ subtotal: 500, discount: 120, total: 380 });
  });

  it('arredonda subtotal, desconto e total para 2 casas', () => {
    expect(
      quote({
        items: [{ price: 10.555, quantity: 1 }],
        customerType: 'vip',
      }),
    ).toEqual({ subtotal: 10.56, discount: 1.58, total: 8.98 });

    expect(
      quote({
        items: [{ price: 19.99, quantity: 3 }],
        customerType: 'vip',
      }),
    ).toEqual({ subtotal: 59.97, discount: 9, total: 50.97 });
  });

  it('aceita cupom ausente, nulo ou vazio', () => {
    const expected = { subtotal: 40, discount: 6, total: 34 };
    const items = [{ price: 20, quantity: 2 }];

    expect(quote({ items, customerType: 'vip' })).toEqual(expected);
    expect(quote({ items, customerType: 'vip', coupon: null })).toEqual(
      expected,
    );
    expect(quote({ items, customerType: 'vip', coupon: '' })).toEqual(expected);
  });

  it('rejeita cupom diferente de PRIMEIRA', () => {
    expect(() =>
      quote({
        items: [{ price: 150, quantity: 1 }],
        customerType: 'regular',
        coupon: 'NATAL',
      }),
    ).toThrow(BadRequestException);
  });

  it.each([
    [{ customerType: 'regular' }],
    [{ items: [], customerType: 'regular' }],
    [{ items: [{ price: 0, quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: -5, quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 0 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1.5 }], customerType: 'regular' }],
    [{ items: [{ price: '10', quantity: 1 }], customerType: 'regular' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'gold' }],
    [{ items: [{ price: 10, quantity: 1 }], customerType: 'VIP' }],
    [{ items: [{ price: 10 }], customerType: 'regular' }],
    [{ items: [null], customerType: 'regular' }],
    [null],
    ['pedido'],
  ])('rejeita dados inválidos %#', (body) => {
    expect(() => quote(body)).toThrow(BadRequestException);
  });
});
