import { Injectable } from '@nestjs/common';
import { Prisma, type Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateProductData,
  ListProductsParams,
  ProductListResponse,
  ProductResponse,
  SortField,
  SortOrder,
} from './products.types';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateProductData): Promise<ProductResponse> {
    const product = await this.prisma.product.create({
      data: {
        name: data.name,
        category: data.category,
        price: data.price,
      },
    });

    return toResponse(product);
  }

  async findAll(params: ListProductsParams): Promise<ProductListResponse> {
    const where = buildWhere(params);
    const orderBy = buildOrderBy(params.sortBy, params.order);

    if (params.search) {
      const rows = await this.prisma.product.findMany({ where, orderBy });
      const matched = filterByName(rows, params.search);
      const start = (params.page - 1) * params.limit;

      return toListResponse(
        matched.slice(start, start + params.limit),
        matched.length,
        params.page,
        params.limit,
      );
    }

    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return toListResponse(rows, total, params.page, params.limit);
  }
}

function buildWhere(params: ListProductsParams): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};

  if (params.category !== undefined) {
    where.category = params.category;
  }

  if (params.minPrice === undefined && params.maxPrice === undefined) {
    return where;
  }

  const price: Prisma.FloatFilter = {};
  if (params.minPrice !== undefined) {
    price.gte = params.minPrice;
  }
  if (params.maxPrice !== undefined) {
    price.lte = params.maxPrice;
  }
  where.price = price;

  return where;
}

function buildOrderBy(
  sortBy: SortField,
  order: SortOrder,
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sortBy) {
    case 'name':
      return [{ name: order }, { id: order }];
    case 'price':
      return [{ price: order }, { id: order }];
    case 'createdAt':
      return [{ createdAt: order }, { id: order }];
  }
}

function normalizeForSearch(value: string): string {
  return value.normalize('NFC').toLowerCase();
}

// SQLite só ignora maiúsculas/minúsculas em ASCII (LIKE/LOWER).
// A busca no nome é feita em memória para também cobrir letras acentuadas.
function filterByName(rows: Product[], search: string): Product[] {
  const term = normalizeForSearch(search);
  return rows.filter((row) => normalizeForSearch(row.name).includes(term));
}

function toResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    createdAt: product.createdAt,
  };
}

function toListResponse(
  rows: Product[],
  total: number,
  page: number,
  limit: number,
): ProductListResponse {
  return {
    data: rows.map((row) => toResponse(row)),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}
