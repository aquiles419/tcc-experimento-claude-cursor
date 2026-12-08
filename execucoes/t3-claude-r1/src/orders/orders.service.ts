import { BadRequestException, Injectable } from "@nestjs/common";
import { QuoteRequest, QuoteResponse } from "./orders.types";

const VIP_DISCOUNT_RATE = 0.15;
const BULK_THRESHOLD = 500;
const BULK_DISCOUNT_RATE = 0.05;
const MAX_DISCOUNT_RATE = 0.3;
const FIRST_ORDER_COUPON = "PRIMEIRA";
const FIRST_ORDER_MIN_SUBTOTAL = 100;
const FIRST_ORDER_DISCOUNT = 20;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class OrdersService {
  quote({ items, customerType, coupon }: QuoteRequest): QuoteResponse {
    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    let discount = 0;

    if (customerType === "vip") {
      discount += subtotal * VIP_DISCOUNT_RATE;
    }

    if (subtotal >= BULK_THRESHOLD) {
      discount += subtotal * BULK_DISCOUNT_RATE;
    }

    if (coupon !== undefined) {
      if (coupon !== FIRST_ORDER_COUPON) {
        throw new BadRequestException("Cupom inválido");
      }
      if (subtotal >= FIRST_ORDER_MIN_SUBTOTAL) {
        discount += FIRST_ORDER_DISCOUNT;
      }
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
