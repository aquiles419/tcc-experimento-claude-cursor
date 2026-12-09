import { BadRequestException } from '@nestjs/common';

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const ORDERS = ['asc', 'desc'] as const;
export type SortField = (typeof SORT_FIELDS)[number];
export type SortOrder = (typeof ORDERS)[number];

export interface ListProductsQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortField;
  order: SortOrder;
  page: number;
  limit: number;
}

const MAX_LIMIT = 100;

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestException(`${field} deve ser um texto não vazio`);
  }
  return value.trim();
}

export function parseCreateProduct(body: unknown): CreateProductInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Corpo da requisição inválido');
  }
  const { name, category, price } = body as Record<string, unknown>;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new BadRequestException('price deve ser um número maior que zero');
  }
  return {
    name: requiredString(name, 'name'),
    category: requiredString(category, 'category'),
    price,
  };
}

function isAbsent(value: unknown): boolean {
  return value === undefined;
}

function optionalString(value: unknown, field: string): string | undefined {
  if (isAbsent(value) || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} inválido`);
  }
  return value;
}

function optionalPrice(value: unknown, field: string): number | undefined {
  if (isAbsent(value)) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestException(`${field} deve ser numérico`);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new BadRequestException(`${field} deve ser numérico`);
  }
  return n;
}

function integer(
  value: unknown,
  field: string,
  fallback: number,
  max?: number,
): number {
  if (isAbsent(value)) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    throw new BadRequestException(`${field} deve ser um inteiro maior que 0`);
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new BadRequestException(`${field} deve ser um inteiro maior que 0`);
  }
  if (max !== undefined && n > max) {
    throw new BadRequestException(`${field} deve ser no máximo ${max}`);
  }
  return n;
}

function oneOf<T extends string>(
  value: unknown,
  field: string,
  options: readonly T[],
  fallback: T,
): T {
  if (isAbsent(value)) return fallback;
  if (typeof value !== 'string' || !options.includes(value as T)) {
    throw new BadRequestException(
      `${field} deve ser um de: ${options.join(', ')}`,
    );
  }
  return value as T;
}

export function parseListProductsQuery(
  query: Record<string, unknown>,
): ListProductsQuery {
  return {
    search: optionalString(query.search, 'search'),
    category: optionalString(query.category, 'category'),
    minPrice: optionalPrice(query.minPrice, 'minPrice'),
    maxPrice: optionalPrice(query.maxPrice, 'maxPrice'),
    sortBy: oneOf(query.sortBy, 'sortBy', SORT_FIELDS, 'createdAt'),
    order: oneOf(query.order, 'order', ORDERS, 'desc'),
    page: integer(query.page, 'page', 1),
    limit: integer(query.limit, 'limit', 10, MAX_LIMIT),
  };
}
