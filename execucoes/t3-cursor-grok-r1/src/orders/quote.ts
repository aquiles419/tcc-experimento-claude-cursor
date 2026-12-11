import { roundMoney } from './money';

export const FIRST_PURCHASE_COUPON = 'PRIMEIRA';

const VIP_DISCOUNT_RATE = 0.15;
const BULK_DISCOUNT_RATE = 0.05;
const BULK_SUBTOTAL_THRESHOLD = 500;
const COUPON_DISCOUNT_AMOUNT = 20;
const COUPON_SUBTOTAL_THRESHOLD = 100;
const MAX_DISCOUNT_RATE = 0.3;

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

export function calculateQuote(request: QuoteRequest): QuoteResponse {
  const subtotalValue = request.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  let discountValue = 0;

  if (request.customerType === 'vip') {
    discountValue += subtotalValue * VIP_DISCOUNT_RATE;
  }

  if (subtotalValue >= BULK_SUBTOTAL_THRESHOLD) {
    discountValue += subtotalValue * BULK_DISCOUNT_RATE;
  }

  if (
    request.coupon === FIRST_PURCHASE_COUPON &&
    subtotalValue >= COUPON_SUBTOTAL_THRESHOLD
  ) {
    discountValue += COUPON_DISCOUNT_AMOUNT;
  }

  const maxDiscount = subtotalValue * MAX_DISCOUNT_RATE;
  if (discountValue > maxDiscount) {
    discountValue = maxDiscount;
  }

  const subtotal = roundMoney(subtotalValue);
  const discount = roundMoney(discountValue);

  return {
    subtotal,
    discount,
    total: roundMoney(subtotal - discount),
  };
}
