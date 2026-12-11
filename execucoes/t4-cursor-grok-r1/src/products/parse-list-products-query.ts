import { BadRequestException } from '@nestjs/common';

export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const SORT_ORDERS = ['asc', 'desc'] as const;

export type ProductSortField = (typeof SORT_FIELDS)[number];
export type ProductSortOrder = (typeof SORT_ORDERS)[number];

export interface ListProductsQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: ProductSortField;
  order: ProductSortOrder;
  page: number;
  limit: number;
}

const INTEGER_PATTERN = /^[+-]?\d+$/;
const DECIMAL_PATTERN = /^[+-]?(?:\d+\.\d+|\d+|\.\d+)(?:[eE][+-]?\d+)?$/;

function invalid(param: string): BadRequestException {
  return new BadRequestException(`Parâmetro ${param} inválido`);
}

function readRaw(query: Record<string, unknown>, key: string): string | undefined {
  if (!Object.hasOwn(query, key)) {
    return undefined;
  }

  const value = query[key];
  if (typeof value !== 'string') {
    throw invalid(key);
  }

  return value;
}

function parseInteger(raw: string): number | null {
  const value = raw.trim();
  if (!INTEGER_PATTERN.test(value)) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }

  return parsed;
}

function parseDecimal(raw: string): number | null {
  const value = raw.trim();
  if (!DECIMAL_PATTERN.test(value)) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return parsed;
}

function isSortField(value: string): value is ProductSortField {
  return value === 'name' || value === 'price' || value === 'createdAt';
}

function isSortOrder(value: string): value is ProductSortOrder {
  return value === 'asc' || value === 'desc';
}

function readPage(query: Record<string, unknown>): number {
  const raw = readRaw(query, 'page');
  if (raw === undefined) {
    return 1;
  }

  const page = parseInteger(raw);
  if (page === null || page < 1) {
    throw invalid('page');
  }

  return page;
}

function readLimit(query: Record<string, unknown>): number {
  const raw = readRaw(query, 'limit');
  if (raw === undefined) {
    return 10;
  }

  const limit = parseInteger(raw);
  if (limit === null || limit < 1 || limit > 100) {
    throw invalid('limit');
  }

  return limit;
}

function readSortBy(query: Record<string, unknown>): ProductSortField {
  const raw = readRaw(query, 'sortBy');
  if (raw === undefined) {
    return 'createdAt';
  }

  const value = raw.trim();
  if (!isSortField(value)) {
    throw invalid('sortBy');
  }

  return value;
}

function readOrder(query: Record<string, unknown>): ProductSortOrder {
  const raw = readRaw(query, 'order');
  if (raw === undefined) {
    return 'desc';
  }

  const value = raw.trim();
  if (!isSortOrder(value)) {
    throw invalid('order');
  }

  return value;
}

function readOptionalPrice(
  query: Record<string, unknown>,
  key: 'minPrice' | 'maxPrice',
): number | undefined {
  const raw = readRaw(query, key);
  if (raw === undefined) {
    return undefined;
  }

  const price = parseDecimal(raw);
  if (price === null) {
    throw invalid(key);
  }

  return price;
}

function readSearch(query: Record<string, unknown>): string | undefined {
  const raw = readRaw(query, 'search');
  if (raw === undefined) {
    return undefined;
  }

  const value = raw.trim();
  if (value.length === 0) {
    return undefined;
  }

  return value;
}

function readCategory(query: Record<string, unknown>): string | undefined {
  const raw = readRaw(query, 'category');
  if (raw === undefined || raw.length === 0) {
    return undefined;
  }

  return raw;
}

export function parseListProductsQuery(query: Record<string, unknown>): ListProductsQuery {
  return {
    search: readSearch(query),
    category: readCategory(query),
    minPrice: readOptionalPrice(query, 'minPrice'),
    maxPrice: readOptionalPrice(query, 'maxPrice'),
    sortBy: readSortBy(query),
    order: readOrder(query),
    page: readPage(query),
    limit: readLimit(query),
  };
}
