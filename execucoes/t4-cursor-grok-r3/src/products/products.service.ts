import { Injectable } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateProductInput,
  ListProductsParams,
  SortField,
  SortOrder,
} from './products.validation';

function foldName(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase('pt-BR');
}

export interface ProductListResult {
  data: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateProductInput): Promise<Product> {
    return this.prisma.product.create({
      data: {
        name: input.name,
        category: input.category,
        price: input.price,
        createdAt: new Date(),
      },
    });
  }

  async findAll(params: ListProductsParams): Promise<ProductListResult> {
    const where = this.buildWhere(params);
    const orderBy = this.buildOrderBy(params.sortBy, params.order);

    if (params.search === undefined) {
      return this.findPage(where, orderBy, params);
    }

    const rows = await this.prisma.product.findMany({ where, orderBy });
    const needle = foldName(params.search);
    const filtered = rows.filter((product) =>
      foldName(product.name).includes(needle),
    );
    const start = (params.page - 1) * params.limit;
    return this.toPage(
      filtered.slice(start, start + params.limit),
      filtered.length,
      params,
    );
  }

  private async findPage(
    where: Prisma.ProductWhereInput,
    orderBy: Prisma.ProductOrderByWithRelationInput[],
    params: ListProductsParams,
  ): Promise<ProductListResult> {
    const skip = (params.page - 1) * params.limit;
    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: params.limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return this.toPage(data, total, params);
  }

  private toPage(
    data: Product[],
    total: number,
    params: ListProductsParams,
  ): ProductListResult {
    return {
      data,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  private buildWhere(params: ListProductsParams): Prisma.ProductWhereInput {
    const where: Prisma.ProductWhereInput = {};

    if (params.category !== undefined) {
      where.category = params.category;
    }

    if (params.minPrice !== undefined || params.maxPrice !== undefined) {
      where.price = {
        ...(params.minPrice !== undefined ? { gte: params.minPrice } : {}),
        ...(params.maxPrice !== undefined ? { lte: params.maxPrice } : {}),
      };
    }

    return where;
  }

  private buildOrderBy(
    sortBy: SortField,
    order: SortOrder,
  ): Prisma.ProductOrderByWithRelationInput[] {
    const tieBreaker: Prisma.ProductOrderByWithRelationInput = { id: order };

    switch (sortBy) {
      case 'name':
        return [{ name: order }, tieBreaker];
      case 'price':
        return [{ price: order }, tieBreaker];
      case 'createdAt':
        return [{ createdAt: order }, tieBreaker];
    }
  }
}
