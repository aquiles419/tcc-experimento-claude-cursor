import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const ORDERS = ['asc', 'desc'] as const;
export const MAX_LIMIT = 100;

type SortField = (typeof SORT_FIELDS)[number];
type Order = (typeof ORDERS)[number];

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

export interface ListProductsInput {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortField;
  order: Order;
  page: number;
  limit: number;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

type RawQuery = Record<string, unknown>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(body: unknown): Promise<Product> {
    return this.prisma.product.create({ data: this.parseCreate(body) });
  }

  async list(rawQuery: RawQuery): Promise<Paginated<Product>> {
    const q = this.parseList(rawQuery);

    const where: Prisma.ProductWhereInput = {};
    // No SQLite o LIKE (usado por "contains") ignora maiúsculas/minúsculas.
    if (q.search) where.name = { contains: q.search };
    if (q.category !== undefined) where.category = q.category;
    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      where.price = {
        ...(q.minPrice !== undefined && { gte: q.minPrice }),
        ...(q.maxPrice !== undefined && { lte: q.maxPrice }),
      };
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      { [q.sortBy]: q.order },
      { id: q.order }, // desempate para paginação estável
    ];

    const [total, data] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    ]);

    return {
      data,
      total,
      page: q.page,
      limit: q.limit,
      totalPages: Math.ceil(total / q.limit),
    };
  }

  private parseCreate(body: unknown): CreateProductInput {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new BadRequestException('Corpo da requisição inválido');
    }
    const { name, category, price } = body as Record<string, unknown>;
    if (typeof name !== 'string' || name.trim() === '') {
      throw new BadRequestException('name é obrigatório e deve ser texto');
    }
    if (typeof category !== 'string' || category.trim() === '') {
      throw new BadRequestException('category é obrigatório e deve ser texto');
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      throw new BadRequestException('price deve ser um número maior que zero');
    }
    return { name: name.trim(), category: category.trim(), price };
  }

  private parseList(q: RawQuery): ListProductsInput {
    const sortBy = this.parseEnum(q, 'sortBy', SORT_FIELDS, 'createdAt');
    const order = this.parseEnum(q, 'order', ORDERS, 'desc');
    const page = this.parseInt(q, 'page', 1, Number.MAX_SAFE_INTEGER);
    const limit = this.parseInt(q, 'limit', 10, MAX_LIMIT);
    const minPrice = this.parseNumber(q, 'minPrice');
    const maxPrice = this.parseNumber(q, 'maxPrice');
    const search = this.str(q, 'search');
    const category = this.str(q, 'category');

    if ((page - 1) * limit > Number.MAX_SAFE_INTEGER / 2) {
      throw new BadRequestException('page muito grande');
    }
    return {
      search: search?.trim() || undefined,
      category,
      minPrice,
      maxPrice,
      sortBy,
      order,
      page,
      limit,
    };
  }

  private str(q: RawQuery, key: string): string | undefined {
    const v = q[key];
    if (v === undefined) return undefined;
    if (typeof v !== 'string') {
      throw new BadRequestException(`${key} deve ser um único texto`);
    }
    return v;
  }

  private parseEnum<T extends string>(
    q: RawQuery,
    key: string,
    options: readonly T[],
    fallback: T,
  ): T {
    const v = this.str(q, key);
    if (v === undefined) return fallback;
    if (!(options as readonly string[]).includes(v)) {
      throw new BadRequestException(
        `${key} deve ser um de: ${options.join(', ')}`,
      );
    }
    return v as T;
  }

  private parseInt(
    q: RawQuery,
    key: string,
    fallback: number,
    max: number,
  ): number {
    const v = this.str(q, key);
    if (v === undefined) return fallback;
    const n = Number(v);
    if (!/^\d+$/.test(v.trim()) || !Number.isSafeInteger(n) || n < 1 || n > max) {
      throw new BadRequestException(
        `${key} deve ser um inteiro entre 1 e ${max}`,
      );
    }
    return n;
  }

  private parseNumber(q: RawQuery, key: string): number | undefined {
    const v = this.str(q, key);
    if (v === undefined) return undefined;
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n)) {
      throw new BadRequestException(`${key} deve ser numérico`);
    }
    return n;
  }
}
