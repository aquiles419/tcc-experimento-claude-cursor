export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export type SortBy = 'name' | 'price' | 'createdAt';
export type Order = 'asc' | 'desc';

export interface ListProductsQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortBy;
  order: Order;
  page: number;
  limit: number;
}

const SORT_FIELDS: readonly SortBy[] = ['name', 'price', 'createdAt'];
const ORDERS: readonly Order[] = ['asc', 'desc'];

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${field} deve ser um texto não vazio`);
  }
  return value.trim();
}

export function parseCreateProduct(body: unknown): CreateProductInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new Error('Corpo da requisição inválido');
  }
  const b = body as Record<string, unknown>;
  const name = requiredString(b.name, 'name');
  const category = requiredString(b.category, 'category');
  const price = b.price;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new Error('price deve ser um número maior que zero');
  }
  return { name, category, price };
}

// Retorna o valor de um parâmetro de query; rejeita parâmetros repetidos (arrays/objetos).
function single(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new Error(`${field} inválido`);
  }
  return value;
}

function parseNumber(value: unknown, field: string): number | undefined {
  const raw = single(value, field);
  if (raw === undefined) return undefined;
  const n = raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`${field} deve ser numérico`);
  }
  return n;
}

function parseInteger(
  value: unknown,
  field: string,
  fallback: number,
  max?: number,
): number {
  const raw = single(value, field);
  if (raw === undefined) return fallback;
  const n = raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${field} deve ser um inteiro maior ou igual a 1`);
  }
  if (max !== undefined && n > max) {
    throw new Error(`${field} deve ser no máximo ${max}`);
  }
  return n;
}

function parseEnum<T extends string>(
  value: unknown,
  field: string,
  options: readonly T[],
  fallback: T,
): T {
  const raw = single(value, field);
  if (raw === undefined) return fallback;
  if (!options.includes(raw as T)) {
    throw new Error(`${field} deve ser um de: ${options.join(', ')}`);
  }
  return raw as T;
}

export function parseListQuery(q: Record<string, unknown>): ListProductsQuery {
  const minPrice = parseNumber(q.minPrice, 'minPrice');
  const maxPrice = parseNumber(q.maxPrice, 'maxPrice');
  const search = single(q.search, 'search');
  const category = single(q.category, 'category');
  return {
    search: search === '' ? undefined : search,
    category: category === '' ? undefined : category,
    minPrice,
    maxPrice,
    sortBy: parseEnum(q.sortBy, 'sortBy', SORT_FIELDS, 'createdAt'),
    order: parseEnum(q.order, 'order', ORDERS, 'desc'),
    page: parseInteger(q.page, 'page', 1),
    limit: parseInteger(q.limit, 'limit', 10, 100),
  };
}
