import { BadRequestException } from '@nestjs/common';

export interface QuoteItem {
  price: number;
  quantity: number;
}

export type CustomerType = 'regular' | 'vip';

export interface QuoteOrderInput {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: string;
}

export interface QuoteOrderResult {
  subtotal: number;
  discount: number;
  total: number;
}

const VIP_PERCENT = 15;
const VOLUME_PERCENT = 5;
const VOLUME_MIN_CENTS = 50000;
const COUPON_CODE = 'PRIMEIRA';
const COUPON_CENTS = 2000;
const COUPON_MIN_CENTS = 10000;
const MAX_DISCOUNT_PERCENT = 30;

function moneyToCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new BadRequestException('valor monetário inválido');
  }

  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(10);
  const match = /^(\d+)\.(\d+)$/.exec(fixed);
  if (!match) {
    throw new BadRequestException('valor monetário inválido');
  }

  const integerPart = match[1] ?? '0';
  const fraction = match[2] ?? '';
  const digits = `${fraction}000`.slice(0, 3);
  const centsFromUnits = Number(integerPart) * 100;
  if (!Number.isSafeInteger(centsFromUnits)) {
    throw new BadRequestException('valor monetário inválido');
  }

  let cents = centsFromUnits + Number(digits.slice(0, 2));
  const thousandths = digits[2] ?? '0';
  if (thousandths >= '5') {
    cents += 1;
  }

  return negative ? -cents : cents;
}

function percentOfCents(amountCents: number, percent: number): number {
  const numerator = amountCents * percent;
  const whole = Math.trunc(numerator / 100);
  const remainder = numerator % 100;
  if (remainder >= 50) {
    return whole + 1;
  }
  return whole;
}

export function calculateQuote(input: QuoteOrderInput): QuoteOrderResult {
  const rawSubtotal = input.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const subtotalCents = moneyToCents(rawSubtotal);

  let percent = 0;
  if (input.customerType === 'vip') {
    percent += VIP_PERCENT;
  }
  if (subtotalCents >= VOLUME_MIN_CENTS) {
    percent += VOLUME_PERCENT;
  }

  let discountCents = percentOfCents(subtotalCents, percent);
  if (input.coupon === COUPON_CODE && subtotalCents >= COUPON_MIN_CENTS) {
    discountCents += COUPON_CENTS;
  }

  const maxDiscountCents = Math.floor(
    (subtotalCents * MAX_DISCOUNT_PERCENT) / 100,
  );
  if (discountCents > maxDiscountCents) {
    discountCents = maxDiscountCents;
  }

  return {
    subtotal: subtotalCents / 100,
    discount: discountCents / 100,
    total: (subtotalCents - discountCents) / 100,
  };
}
