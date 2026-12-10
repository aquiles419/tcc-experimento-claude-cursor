import { BadRequestException } from '@nestjs/common';

export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const ORDERS = ['asc', 'desc'] as const;

export type SortField = (typeof SORT_FIELDS)[number];
export type Order = (typeof ORDERS)[number];

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export interface ListProductsQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortField;
  order: Order;
  page: number;
  limit: number;
}

export const MAX_LIMIT = 100;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireText(body: Raw, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestException(`${field} deve ser um texto não vazio`);
  }
  return value.trim();
}

export function parseCreateProduct(body: unknown): CreateProductInput {
  if (!isRecord(body)) {
    throw new BadRequestException('Corpo da requisição inválido');
  }
  const name = requireText(body, 'name');
  const category = requireText(body, 'category');
  const price = body.price;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new BadRequestException('price deve ser um número maior que zero');
  }
  return { name, category, price };
}

/** Retorna o valor como string única; undefined se ausente. */
function single(query: Raw, field: string): string | undefined {
  const value = query[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} inválido`);
  }
  return value;
}

function parseInteger(
  query: Raw,
  field: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = single(query, field);
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new BadRequestException(`${field} deve ser um inteiro`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new BadRequestException(
      `${field} deve estar entre ${min} e ${max}`,
    );
  }
  return value;
}

function parsePrice(query: Raw, field: string): number | undefined {
  const raw = single(query, field);
  if (raw === undefined) return undefined;
  const value = raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isFinite(value)) {
    throw new BadRequestException(`${field} deve ser numérico`);
  }
  return value;
}

function parseChoice<T extends string>(
  query: Raw,
  field: string,
  options: readonly T[],
  fallback: T,
): T {
  const raw = single(query, field);
  if (raw === undefined) return fallback;
  const found = options.find((option) => option === raw);
  if (!found) {
    throw new BadRequestException(
      `${field} deve ser um de: ${options.join(', ')}`,
    );
  }
  return found;
}

export function parseListQuery(query: unknown): ListProductsQuery {
  const q: Raw = isRecord(query) ? query : {};
  const search = single(q, 'search')?.trim();
  const category = single(q, 'category')?.trim();
  return {
    search: search || undefined,
    category: category || undefined,
    minPrice: parsePrice(q, 'minPrice'),
    maxPrice: parsePrice(q, 'maxPrice'),
    sortBy: parseChoice(q, 'sortBy', SORT_FIELDS, 'createdAt'),
    order: parseChoice(q, 'order', ORDERS, 'desc'),
    page: parseInteger(q, 'page', 1, 1, 1_000_000_000),
    limit: parseInteger(q, 'limit', 10, 1, MAX_LIMIT),
  };
}
