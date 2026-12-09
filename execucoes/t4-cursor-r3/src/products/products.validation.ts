import { BadRequestException } from "@nestjs/common";

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export const SORT_FIELDS = ["name", "price", "createdAt"] as const;
export type SortField = (typeof SORT_FIELDS)[number];
export type SortOrder = "asc" | "desc";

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

export const MAX_LIMIT = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCreateProduct(body: unknown): CreateProductInput {
  if (!isRecord(body)) {
    throw new BadRequestException("Corpo da requisição inválido");
  }
  const { name, category, price } = body;
  if (typeof name !== "string" || name.trim() === "") {
    throw new BadRequestException("name é obrigatório e deve ser um texto");
  }
  if (typeof category !== "string" || category.trim() === "") {
    throw new BadRequestException("category é obrigatório e deve ser um texto");
  }
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    throw new BadRequestException("price deve ser um número maior que zero");
  }
  return { name: name.trim(), category: category.trim(), price };
}

function single(
  query: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new BadRequestException(`${key} inválido`);
  }
  return value;
}

function parseNumber(value: string | undefined, key: string) {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  const parsed = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(parsed)) {
    throw new BadRequestException(`${key} deve ser numérico`);
  }
  return parsed;
}

function parseInteger(
  value: string | undefined,
  key: string,
  fallback: number,
): number {
  if (value === undefined) return fallback;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new BadRequestException(
      `${key} deve ser um inteiro maior ou igual a 1`,
    );
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new BadRequestException(
      `${key} deve ser um inteiro maior ou igual a 1`,
    );
  }
  return parsed;
}

export function parseListQuery(
  query: Record<string, unknown>,
): ListProductsQuery {
  const sortBy = single(query, "sortBy") ?? "createdAt";
  if (!(SORT_FIELDS as readonly string[]).includes(sortBy)) {
    throw new BadRequestException(
      `sortBy deve ser um de: ${SORT_FIELDS.join(", ")}`,
    );
  }
  const order = single(query, "order") ?? "desc";
  if (order !== "asc" && order !== "desc") {
    throw new BadRequestException("order deve ser asc ou desc");
  }
  const limit = parseInteger(single(query, "limit"), "limit", 10);
  if (limit > MAX_LIMIT) {
    throw new BadRequestException(`limit deve ser no máximo ${MAX_LIMIT}`);
  }
  const page = parseInteger(single(query, "page"), "page", 1);

  const search = single(query, "search")?.trim();
  const category = single(query, "category");

  return {
    search: search ? search : undefined,
    category: category === "" ? undefined : category,
    minPrice: parseNumber(single(query, "minPrice"), "minPrice"),
    maxPrice: parseNumber(single(query, "maxPrice"), "maxPrice"),
    sortBy: sortBy as SortField,
    order,
    page,
    limit,
  };
}
