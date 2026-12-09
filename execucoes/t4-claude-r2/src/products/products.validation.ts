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
const NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const INTEGER_PATTERN = /^[+-]?\d+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireText(
  body: Record<string, unknown>,
  field: string,
): string {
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

/** Retorna o valor como string única, undefined se ausente; 400 se repetido/objeto. */
function single(
  query: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = query[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} inválido`);
  }
  return value;
}

function parsePrice(
  query: Record<string, unknown>,
  field: string,
): number | undefined {
  const raw = single(query, field)?.trim();
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!NUMBER_PATTERN.test(raw) || !Number.isFinite(value)) {
    throw new BadRequestException(`${field} deve ser numérico`);
  }
  return value;
}

function parseInteger(
  query: Record<string, unknown>,
  field: string,
  fallback: number,
): number {
  const raw = single(query, field)?.trim();
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!INTEGER_PATTERN.test(raw) || !Number.isSafeInteger(value) || value < 1) {
    throw new BadRequestException(`${field} deve ser um inteiro maior ou igual a 1`);
  }
  return value;
}

function parseEnum<T extends string>(
  query: Record<string, unknown>,
  field: string,
  options: readonly T[],
  fallback: T,
): T {
  const raw = single(query, field);
  if (raw === undefined) return fallback;
  if (!(options as readonly string[]).includes(raw)) {
    throw new BadRequestException(
      `${field} deve ser um de: ${options.join(', ')}`,
    );
  }
  return raw as T;
}

export function parseListQuery(query: Record<string, unknown>): ListProductsQuery {
  const limit = parseInteger(query, 'limit', 10);
  if (limit > MAX_LIMIT) {
    throw new BadRequestException(`limit deve ser no máximo ${MAX_LIMIT}`);
  }
  const minPrice = parsePrice(query, 'minPrice');
  const maxPrice = parsePrice(query, 'maxPrice');
  const search = single(query, 'search');
  const category = single(query, 'category');

  return {
    search: search === undefined || search === '' ? undefined : search,
    category: category === undefined || category === '' ? undefined : category,
    minPrice,
    maxPrice,
    sortBy: parseEnum(query, 'sortBy', SORT_FIELDS, 'createdAt'),
    order: parseEnum(query, 'order', ORDERS, 'desc'),
    page: parseInteger(query, 'page', 1),
    limit,
  };
}
