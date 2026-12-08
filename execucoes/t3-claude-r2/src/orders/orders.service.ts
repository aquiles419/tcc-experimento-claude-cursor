import { BadRequestException, Injectable } from "@nestjs/common";

export type CustomerType = "regular" | "vip";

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
const FIRST_COUPON = "PRIMEIRA";
const FIRST_COUPON_AMOUNT = 20;
const FIRST_COUPON_MIN_SUBTOTAL = 100;

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

@Injectable()
export class OrdersService {
  /** Valida o corpo bruto da requisição; lança 400 se for inválido. */
  parseQuoteRequest(body: unknown): QuoteRequest {
    if (!isRecord(body)) {
      throw new BadRequestException("Corpo da requisição inválido");
    }

    const { items, customerType, coupon } = body;

    if (!Array.isArray(items) || items.length < 1) {
      throw new BadRequestException(
        "items deve ser uma lista com pelo menos 1 item",
      );
    }

    const parsedItems = items.map((item, index): QuoteItem => {
      if (!isRecord(item)) {
        throw new BadRequestException(`items[${index}] inválido`);
      }
      const { price, quantity } = item;
      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new BadRequestException(
          `items[${index}].price deve ser um número maior que zero`,
        );
      }
      if (
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        throw new BadRequestException(
          `items[${index}].quantity deve ser um inteiro maior ou igual a 1`,
        );
      }
      return { price, quantity };
    });

    if (customerType !== "regular" && customerType !== "vip") {
      throw new BadRequestException('customerType deve ser "regular" ou "vip"');
    }

    if (coupon !== undefined && coupon !== null && typeof coupon !== "string") {
      throw new BadRequestException("coupon deve ser um texto");
    }

    return {
      items: parsedItems,
      customerType,
      coupon: coupon ?? undefined,
    };
  }

  quote(request: QuoteRequest): QuoteResponse {
    const { items, customerType, coupon } = request;

    if (coupon !== undefined && coupon !== FIRST_COUPON) {
      throw new BadRequestException("Cupom inválido");
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    let discount = 0;
    if (customerType === "vip") {
      discount += subtotal * VIP_RATE;
    }
    if (subtotal >= BULK_THRESHOLD) {
      discount += subtotal * BULK_RATE;
    }
    if (coupon === FIRST_COUPON && subtotal >= FIRST_COUPON_MIN_SUBTOTAL) {
      discount += FIRST_COUPON_AMOUNT;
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
