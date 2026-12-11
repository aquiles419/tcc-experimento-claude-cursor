import { BadRequestException } from '@nestjs/common';

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const SORT_ORDERS = ['asc', 'desc'] as const;

export type SortField = (typeof SORT_FIELDS)[number];
export type SortOrder = (typeof SORT_ORDERS)[number];

export interface ListProductsParams {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortField;
  order: SortOrder;
  page: number;
  limit: number;
}

function invalid(message: string): never {
  throw new BadRequestException(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(`${field} é obrigatório`);
  }
  return value.trim();
}

function readPrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    invalid('price deve ser um número maior que zero');
  }
  return value;
}

export function parseCreateProductBody(body: unknown): CreateProductInput {
  if (!isRecord(body)) {
    invalid('Dados inválidos');
  }

  return {
    name: readRequiredText(body.name, 'name'),
    category: readRequiredText(body.category, 'category'),
    price: readPrice(body.price),
  };
}

function readOptionalSearch(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    invalid('search inválido');
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function readOptionalCategory(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    invalid('category inválido');
  }
  return value;
}

function readOptionalNumber(
  value: unknown,
  field: 'minPrice' | 'maxPrice',
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      invalid(`${field} deve ser numérico`);
    }
    return value;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(`${field} deve ser numérico`);
  }
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) {
    invalid(`${field} deve ser numérico`);
  }
  return parsed;
}

function isSortField(value: string): value is SortField {
  return value === 'name' || value === 'price' || value === 'createdAt';
}

function readSortBy(value: unknown): SortField {
  if (value === undefined) {
    return 'createdAt';
  }
  if (typeof value === 'string' && isSortField(value)) {
    return value;
  }
  invalid('sortBy inválido');
}

function readOrder(value: unknown): SortOrder {
  if (value === undefined) {
    return 'desc';
  }
  if (value === 'asc' || value === 'desc') {
    return value;
  }
  invalid('order inválido');
}

function readPositiveInt(value: unknown, field: string): number {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 1) {
      invalid(`${field} inválido`);
    }
    return value;
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    invalid(`${field} inválido`);
  }
  const parsed = Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    invalid(`${field} inválido`);
  }
  return parsed;
}

function readPage(value: unknown): number {
  if (value === undefined) {
    return 1;
  }
  return readPositiveInt(value, 'page');
}

function readLimit(value: unknown): number {
  if (value === undefined) {
    return 10;
  }
  const limit = readPositiveInt(value, 'limit');
  if (limit > 100) {
    invalid('limit deve ser no máximo 100');
  }
  return limit;
}

export function parseListProductsQuery(query: unknown): ListProductsParams {
  if (!isRecord(query)) {
    invalid('Parâmetros inválidos');
  }

  return {
    search: readOptionalSearch(query.search),
    category: readOptionalCategory(query.category),
    minPrice: readOptionalNumber(query.minPrice, 'minPrice'),
    maxPrice: readOptionalNumber(query.maxPrice, 'maxPrice'),
    sortBy: readSortBy(query.sortBy),
    order: readOrder(query.order),
    page: readPage(query.page),
    limit: readLimit(query.limit),
  };
}
