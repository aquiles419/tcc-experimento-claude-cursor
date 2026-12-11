import { BadRequestException } from '@nestjs/common';
import {
  SORT_FIELDS,
  SORT_ORDERS,
  type CreateProductData,
  type ListProductsParams,
  type SortField,
  type SortOrder,
} from './products.types';

const NUMBER_PATTERN = /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const INTEGER_PATTERN = /^\d+$/;

function badRequest(message: string): never {
  throw new BadRequestException(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRequiredText(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    badRequest(`${label} inválido`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    badRequest(`${label} inválido`);
  }

  return trimmed;
}

function parseCreatePrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    badRequest('Preço inválido');
  }

  return value;
}

export function parseCreateProduct(body: unknown): CreateProductData {
  if (!isPlainObject(body)) {
    badRequest('Dados inválidos');
  }

  return {
    name: parseRequiredText(body.name, 'Nome'),
    category: parseRequiredText(body.category, 'Categoria'),
    price: parseCreatePrice(body.price),
  };
}

function readQueryString(
  query: Record<string, unknown>,
  key: string,
): string | undefined {
  if (!Object.hasOwn(query, key)) {
    return undefined;
  }

  const value = query[key];
  if (typeof value !== 'string') {
    badRequest(`Parâmetro ${key} inválido`);
  }

  return value;
}

function parseSearch(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }

  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function parseQueryNumber(
  raw: string | undefined,
  key: string,
): number | undefined {
  if (raw === undefined) {
    return undefined;
  }

  const trimmed = raw.trim();
  if (!NUMBER_PATTERN.test(trimmed)) {
    badRequest(`Parâmetro ${key} inválido`);
  }

  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    badRequest(`Parâmetro ${key} inválido`);
  }

  return value;
}

function parseEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  fallback: T,
  key: string,
): T {
  if (raw === undefined) {
    return fallback;
  }

  const match = allowed.find((option) => option === raw);
  if (!match) {
    badRequest(`Parâmetro ${key} inválido`);
  }

  return match;
}

function parseQueryInt(
  raw: string | undefined,
  key: string,
  fallback: number,
  max?: number,
): number {
  if (raw === undefined) {
    return fallback;
  }

  const trimmed = raw.trim();
  if (!INTEGER_PATTERN.test(trimmed)) {
    badRequest(`Parâmetro ${key} inválido`);
  }

  const value = Number(trimmed);
  const aboveMax = max !== undefined && value > max;
  if (!Number.isSafeInteger(value) || value < 1 || aboveMax) {
    badRequest(`Parâmetro ${key} inválido`);
  }

  return value;
}

export function parseListProductsQuery(
  query: unknown,
): ListProductsParams {
  if (!isPlainObject(query)) {
    badRequest('Parâmetros inválidos');
  }

  const page = parseQueryInt(readQueryString(query, 'page'), 'page', 1);
  const limit = parseQueryInt(
    readQueryString(query, 'limit'),
    'limit',
    10,
    100,
  );

  if (!Number.isSafeInteger((page - 1) * limit)) {
    badRequest('Parâmetro page inválido');
  }

  return {
    search: parseSearch(readQueryString(query, 'search')),
    category: readQueryString(query, 'category'),
    minPrice: parseQueryNumber(readQueryString(query, 'minPrice'), 'minPrice'),
    maxPrice: parseQueryNumber(readQueryString(query, 'maxPrice'), 'maxPrice'),
    sortBy: parseEnum<SortField>(
      readQueryString(query, 'sortBy'),
      SORT_FIELDS,
      'createdAt',
      'sortBy',
    ),
    order: parseEnum<SortOrder>(
      readQueryString(query, 'order'),
      SORT_ORDERS,
      'desc',
      'order',
    ),
    page,
    limit,
  };
}
