import { BadRequestException } from '@nestjs/common';
import {
  FIRST_PURCHASE_COUPON,
  type CustomerType,
  type QuoteItem,
  type QuoteRequest,
} from './quote';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseQuoteRequest(body: unknown): QuoteRequest {
  if (!isRecord(body)) {
    throw new BadRequestException('Corpo da requisição inválido');
  }

  const request: QuoteRequest = {
    items: parseItems(body.items),
    customerType: parseCustomerType(body.customerType),
  };

  const coupon = parseCoupon(body.coupon);
  if (coupon !== undefined) {
    request.coupon = coupon;
  }

  return request;
}

function parseItems(value: unknown): QuoteItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new BadRequestException('O pedido deve ter pelo menos um item');
  }

  return value.map((item) => parseItem(item));
}

function parseItem(value: unknown): QuoteItem {
  if (!isRecord(value)) {
    throw new BadRequestException('Item inválido');
  }

  return {
    price: parsePrice(value.price),
    quantity: parseQuantity(value.quantity),
  };
}

function parsePrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new BadRequestException('Preço inválido');
  }

  return value;
}

function parseQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new BadRequestException('Quantidade inválida');
  }

  return value;
}

function parseCustomerType(value: unknown): CustomerType {
  if (value === 'regular' || value === 'vip') {
    return value;
  }

  throw new BadRequestException('Tipo de cliente inválido');
}

function parseCoupon(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (value !== FIRST_PURCHASE_COUPON) {
    throw new BadRequestException('Cupom inválido');
  }

  return FIRST_PURCHASE_COUPON;
}
