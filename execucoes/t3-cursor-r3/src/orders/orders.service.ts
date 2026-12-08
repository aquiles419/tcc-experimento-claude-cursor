import { BadRequestException, Injectable } from '@nestjs/common';

export type CustomerType = 'regular' | 'vip';

export interface QuoteItem {
  price: number;
  quantity: number;
}

export interface QuoteRequest {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: string;
}

export interface QuoteResponse {
  subtotal: number;
  discount: number;
  total: number;
}

const VIP_RATE = 0.15;
const BULK_RATE = 0.05;
const BULK_THRESHOLD = 500;
const MAX_DISCOUNT_RATE = 0.3;
const COUPON_FIRST = 'PRIMEIRA';
const COUPON_FIRST_VALUE = 20;
const COUPON_FIRST_MIN_SUBTOTAL = 100;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class OrdersService {
  parseQuoteRequest(body: unknown): QuoteRequest {
    if (!isRecord(body)) {
      throw new BadRequestException('Corpo da requisição inválido');
    }

    const { items, customerType, coupon } = body;

    if (!Array.isArray(items) || items.length < 1) {
      throw new BadRequestException('items deve ter pelo menos 1 item');
    }

    const parsedItems: QuoteItem[] = items.map((item: unknown) => {
      if (!isRecord(item)) {
        throw new BadRequestException('Item inválido');
      }
      const { price, quantity } = item;
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
        throw new BadRequestException('price deve ser um número maior que zero');
      }
      if (
        typeof quantity !== 'number' ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        throw new BadRequestException(
          'quantity deve ser um inteiro maior ou igual a 1',
        );
      }
      return { price, quantity };
    });

    if (customerType !== 'regular' && customerType !== 'vip') {
      throw new BadRequestException('customerType deve ser "regular" ou "vip"');
    }

    let parsedCoupon: string | undefined;
    if (coupon !== undefined && coupon !== null) {
      if (typeof coupon !== 'string') {
        throw new BadRequestException('coupon deve ser um texto');
      }
      // Cupom vazio é tratado como ausente.
      if (coupon.trim() !== '') {
        parsedCoupon = coupon;
      }
    }

    return { items: parsedItems, customerType, coupon: parsedCoupon };
  }

  quote(request: QuoteRequest): QuoteResponse {
    const { items, customerType, coupon } = request;

    if (coupon !== undefined && coupon !== COUPON_FIRST) {
      throw new BadRequestException('Cupom inválido');
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    let rate = 0;
    if (customerType === 'vip') rate += VIP_RATE;
    if (subtotal >= BULK_THRESHOLD) rate += BULK_RATE;

    let discount = subtotal * rate;
    if (coupon === COUPON_FIRST && subtotal >= COUPON_FIRST_MIN_SUBTOTAL) {
      discount += COUPON_FIRST_VALUE;
    }

    discount = Math.min(discount, subtotal * MAX_DISCOUNT_RATE);

    const roundedSubtotal = round2(subtotal);
    const roundedDiscount = round2(discount);

    return {
      subtotal: roundedSubtotal,
      discount: roundedDiscount,
      total: round2(roundedSubtotal - roundedDiscount),
    };
  }
}
