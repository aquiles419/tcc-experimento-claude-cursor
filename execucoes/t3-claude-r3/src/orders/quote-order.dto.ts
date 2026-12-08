import { BadRequestException } from "@nestjs/common";

export type CustomerType = "regular" | "vip";

export interface QuoteItem {
  price: number;
  quantity: number;
}

export interface QuoteOrderDto {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: string;
}

export interface QuoteResult {
  subtotal: number;
  discount: number;
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseItem(raw: unknown, index: number): QuoteItem {
  if (!isRecord(raw)) {
    throw new BadRequestException(`items[${index}] deve ser um objeto`);
  }
  const { price, quantity } = raw;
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
}

/** Valida o corpo bruto da requisição e devolve um DTO tipado. */
export function parseQuoteOrderDto(body: unknown): QuoteOrderDto {
  if (!isRecord(body)) {
    throw new BadRequestException("Corpo da requisição inválido");
  }
  const { items, customerType, coupon } = body;

  if (!Array.isArray(items) || items.length < 1) {
    throw new BadRequestException("items deve ter pelo menos 1 item");
  }
  if (customerType !== "regular" && customerType !== "vip") {
    throw new BadRequestException('customerType deve ser "regular" ou "vip"');
  }
  if (coupon !== undefined && coupon !== null && typeof coupon !== "string") {
    throw new BadRequestException("coupon deve ser um texto");
  }

  return {
    items: items.map((item, index) => parseItem(item, index)),
    customerType,
    coupon: coupon ?? undefined,
  };
}
