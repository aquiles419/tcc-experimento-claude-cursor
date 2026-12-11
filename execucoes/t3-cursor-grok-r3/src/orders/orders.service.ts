import { BadRequestException, Injectable } from '@nestjs/common';
import {
  calculateQuote,
  QuoteItem,
  QuoteOrderInput,
  QuoteOrderResult,
  CustomerType,
} from './quote-order';

const COUPON_CODE = 'PRIMEIRA';

@Injectable()
export class OrdersService {
  quote(body: unknown): QuoteOrderResult {
    return calculateQuote(parseQuoteRequest(body));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseQuoteRequest(body: unknown): QuoteOrderInput {
  if (!isRecord(body)) {
    throw new BadRequestException('corpo da requisição inválido');
  }

  const coupon = parseCoupon(body.coupon, Object.hasOwn(body, 'coupon'));
  return {
    items: parseItems(body.items),
    customerType: parseCustomerType(body.customerType),
    ...(coupon === undefined ? {} : { coupon }),
  };
}

function parseItems(value: unknown): QuoteItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new BadRequestException(
      'items deve ser uma lista com pelo menos um item',
    );
  }

  const items: QuoteItem[] = [];
  for (const item of value) {
    items.push(parseItem(item));
  }
  return items;
}

function parseItem(value: unknown): QuoteItem {
  if (!isRecord(value)) {
    throw new BadRequestException('cada item deve ter price e quantity');
  }

  return {
    price: parsePrice(value.price),
    quantity: parseQuantity(value.quantity),
  };
}

function parsePrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new BadRequestException('price deve ser um número maior que zero');
  }
  return value;
}

function parseQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new BadRequestException(
      'quantity deve ser um inteiro maior ou igual a 1',
    );
  }
  return value;
}

function parseCustomerType(value: unknown): CustomerType {
  if (value === 'regular' || value === 'vip') {
    return value;
  }
  throw new BadRequestException('customerType deve ser "regular" ou "vip"');
}

function parseCoupon(value: unknown, present: boolean): string | undefined {
  if (!present || value === undefined || value === null || value === '') {
    return undefined;
  }
  if (value !== COUPON_CODE) {
    throw new BadRequestException('cupom inválido');
  }
  return COUPON_CODE;
}
