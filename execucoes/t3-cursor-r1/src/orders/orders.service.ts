import { BadRequestException, Injectable } from '@nestjs/common';

export interface QuoteResult {
  subtotal: number;
  discount: number;
  total: number;
}

type CustomerType = 'regular' | 'vip';

interface QuoteItem {
  price: number;
  quantity: number;
}

interface QuoteInput {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: string;
}

const VIP_RATE = 0.15;
const BIG_ORDER_RATE = 0.05;
const BIG_ORDER_THRESHOLD = 500;
const MAX_DISCOUNT_RATE = 0.3;
const FIRST_COUPON = 'PRIMEIRA';
const FIRST_COUPON_VALUE = 20;
const FIRST_COUPON_MIN_SUBTOTAL = 100;

function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseItem(item: unknown): QuoteItem {
  if (!isPlainObject(item)) {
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
}

function parseInput(body: unknown): QuoteInput {
  if (!isPlainObject(body)) {
    throw new BadRequestException('Corpo da requisição inválido');
  }
  const { items, customerType, coupon } = body;

  if (!Array.isArray(items) || items.length < 1) {
    throw new BadRequestException(
      'items deve ser uma lista com pelo menos 1 item',
    );
  }
  if (customerType !== 'regular' && customerType !== 'vip') {
    throw new BadRequestException('customerType deve ser "regular" ou "vip"');
  }
  if (coupon !== undefined && coupon !== null && typeof coupon !== 'string') {
    throw new BadRequestException('coupon deve ser um texto');
  }
  if (typeof coupon === 'string' && coupon !== FIRST_COUPON) {
    throw new BadRequestException('Cupom inválido');
  }

  return {
    items: (items as unknown[]).map(parseItem),
    customerType,
    coupon: typeof coupon === 'string' ? coupon : undefined,
  };
}

function computeDiscount(subtotal: number, input: QuoteInput): number {
  let rate = 0;
  if (input.customerType === 'vip') rate += VIP_RATE;
  if (subtotal >= BIG_ORDER_THRESHOLD) rate += BIG_ORDER_RATE;

  const couponApplies =
    input.coupon === FIRST_COUPON && subtotal >= FIRST_COUPON_MIN_SUBTOTAL;
  const fixed = couponApplies ? FIRST_COUPON_VALUE : 0;

  return Math.min(subtotal * rate + fixed, subtotal * MAX_DISCOUNT_RATE);
}

@Injectable()
export class OrdersService {
  quote(body: unknown): QuoteResult {
    const input = parseInput(body);

    const rawSubtotal = input.items.reduce(
      (sum, { price, quantity }) => sum + price * quantity,
      0,
    );
    if (!Number.isFinite(rawSubtotal)) {
      throw new BadRequestException('Valores fora do intervalo permitido');
    }

    const subtotal = round2(rawSubtotal);
    const discount = round2(computeDiscount(subtotal, input));

    return { subtotal, discount, total: round2(subtotal - discount) };
  }
}
