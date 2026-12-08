import { BadRequestException, Injectable } from "@nestjs/common";
import { QuoteOrderDto, QuoteResult } from "./quote-order.dto";

const VIP_RATE = 0.15;
const HIGH_SUBTOTAL_THRESHOLD = 500;
const HIGH_SUBTOTAL_RATE = 0.05;
const MAX_DISCOUNT_RATE = 0.3;
const FIRST_ORDER_COUPON = "PRIMEIRA";
const FIRST_ORDER_DISCOUNT = 20;
const FIRST_ORDER_MIN_SUBTOTAL = 100;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class OrdersService {
  quote(dto: QuoteOrderDto): QuoteResult {
    const subtotal = dto.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    let discount = 0;
    if (dto.customerType === "vip") {
      discount += subtotal * VIP_RATE;
    }
    if (subtotal >= HIGH_SUBTOTAL_THRESHOLD) {
      discount += subtotal * HIGH_SUBTOTAL_RATE;
    }
    discount += this.couponDiscount(dto.coupon, subtotal);
    discount = Math.min(discount, subtotal * MAX_DISCOUNT_RATE);

    const roundedSubtotal = round2(subtotal);
    const roundedDiscount = round2(discount);
    return {
      subtotal: roundedSubtotal,
      discount: roundedDiscount,
      total: round2(roundedSubtotal - roundedDiscount),
    };
  }

  private couponDiscount(coupon: string | undefined, subtotal: number): number {
    if (coupon === undefined) {
      return 0;
    }
    if (coupon !== FIRST_ORDER_COUPON) {
      throw new BadRequestException("Cupom inválido");
    }
    return subtotal >= FIRST_ORDER_MIN_SUBTOTAL ? FIRST_ORDER_DISCOUNT : 0;
  }
}
