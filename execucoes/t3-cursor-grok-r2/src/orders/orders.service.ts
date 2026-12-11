import { BadRequestException, Injectable } from '@nestjs/common';

const INVALID_QUOTE = 'Dados do pedido inválidos';
const COUPON_PRIMEIRA = 'PRIMEIRA';
const VIP_PERCENT = 15;
const VOLUME_PERCENT = 5;
const MAX_DISCOUNT_PERCENT = 30;
const VOLUME_MIN_CENTS = 50_000;
const COUPON_MIN_CENTS = 10_000;
const COUPON_DISCOUNT_CENTS = 2_000;
const CENT_SCALE = 100;

export type CustomerType = 'regular' | 'vip';

export interface QuoteItem {
  price: number;
  quantity: number;
}

export interface QuoteRequest {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: typeof COUPON_PRIMEIRA;
}

export interface QuoteResponse {
  subtotal: number;
  discount: number;
  total: number;
}

@Injectable()
export class OrdersService {
  quote(body: unknown): QuoteResponse {
    return calculateQuote(parseQuoteRequest(body));
  }
}

function invalidQuote(): never {
  throw new BadRequestException(INVALID_QUOTE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositivePrice(price: unknown): price is number {
  return typeof price === 'number' && Number.isFinite(price) && price > 0;
}

function isValidQuantity(quantity: unknown): quantity is number {
  return (
    typeof quantity === 'number' && Number.isInteger(quantity) && quantity >= 1
  );
}

function parseItem(item: unknown): QuoteItem {
  if (!isRecord(item)) {
    invalidQuote();
  }

  const { price, quantity } = item;
  if (!isPositivePrice(price)) {
    invalidQuote();
  }
  if (!isValidQuantity(quantity)) {
    invalidQuote();
  }

  return { price, quantity };
}

function parseCustomerType(customerType: unknown): CustomerType {
  if (customerType !== 'regular' && customerType !== 'vip') {
    invalidQuote();
  }

  return customerType;
}

function parseCoupon(coupon: unknown): QuoteRequest['coupon'] {
  if (coupon === undefined || coupon === null || coupon === '') {
    return undefined;
  }
  if (coupon !== COUPON_PRIMEIRA) {
    invalidQuote();
  }

  return coupon;
}

function parseQuoteRequest(body: unknown): QuoteRequest {
  if (!isRecord(body)) {
    invalidQuote();
  }

  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length < 1) {
    invalidQuote();
  }

  return {
    items: rawItems.map((item: unknown) => parseItem(item)),
    customerType: parseCustomerType(body.customerType),
    coupon: parseCoupon(body.coupon),
  };
}

function toCents(value: number): number {
  const cents = Math.round(Number((value * CENT_SCALE).toPrecision(15)));
  if (!Number.isSafeInteger(cents)) {
    invalidQuote();
  }

  return cents;
}

function roundScaledToCents(scaled: number): number {
  const remainder = scaled % CENT_SCALE;
  const base = (scaled - remainder) / CENT_SCALE;
  return remainder >= CENT_SCALE / 2 ? base + 1 : base;
}

function fromCents(cents: number): number {
  return cents / CENT_SCALE;
}

function calculateQuote(request: QuoteRequest): QuoteResponse {
  const rawSubtotal = request.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  if (!Number.isFinite(rawSubtotal)) {
    invalidQuote();
  }

  const subtotalCents = toCents(rawSubtotal);
  let discountScaled = 0;

  if (request.customerType === 'vip') {
    discountScaled += subtotalCents * VIP_PERCENT;
  }
  if (subtotalCents >= VOLUME_MIN_CENTS) {
    discountScaled += subtotalCents * VOLUME_PERCENT;
  }
  if (request.coupon === COUPON_PRIMEIRA && subtotalCents >= COUPON_MIN_CENTS) {
    discountScaled += COUPON_DISCOUNT_CENTS * CENT_SCALE;
  }

  const maxDiscountScaled = subtotalCents * MAX_DISCOUNT_PERCENT;
  if (discountScaled > maxDiscountScaled) {
    discountScaled = maxDiscountScaled;
  }
  if (!Number.isSafeInteger(discountScaled)) {
    invalidQuote();
  }

  const discountCents = roundScaledToCents(discountScaled);

  return {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discountCents),
    total: fromCents(subtotalCents - discountCents),
  };
}
