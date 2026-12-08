import { BadRequestException } from "@nestjs/common";
import {
  CUSTOMER_TYPES,
  CustomerType,
  QuoteItem,
  QuoteRequest,
} from "./orders.types";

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

/**
 * Valida o corpo bruto da requisição e o converte em um QuoteRequest tipado.
 * Lança BadRequestException (400) para qualquer dado inválido.
 */
export function parseQuoteRequest(body: unknown): QuoteRequest {
  if (!isRecord(body)) {
    throw new BadRequestException("O corpo da requisição deve ser um objeto");
  }

  const { items, customerType, coupon } = body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new BadRequestException(
      "items deve ser uma lista com ao menos 1 item",
    );
  }

  if (
    typeof customerType !== "string" ||
    !CUSTOMER_TYPES.includes(customerType as CustomerType)
  ) {
    throw new BadRequestException('customerType deve ser "regular" ou "vip"');
  }

  if (coupon !== undefined && coupon !== null && typeof coupon !== "string") {
    throw new BadRequestException("coupon deve ser um texto");
  }

  return {
    items: items.map((item: unknown, index) => parseItem(item, index)),
    customerType: customerType as CustomerType,
    coupon: coupon ?? undefined,
  };
}
