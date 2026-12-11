import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { parseCreateProduct } from './parse-create-product';
import {
  ListProductsQuery,
  ProductSortField,
  ProductSortOrder,
  parseListProductsQuery,
} from './parse-list-products-query';

export interface ProductList {
  data: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(body: unknown): Promise<Product> {
    const data = parseCreateProduct(body);
    return this.prisma.product.create({ data });
  }

  async findAll(query: Record<string, unknown>): Promise<ProductList> {
    const params = parseListProductsQuery(query);
    const skip = (params.page - 1) * params.limit;
    if (!Number.isSafeInteger(skip)) {
      throw new BadRequestException('Parâmetro page inválido');
    }

    const where = buildWhere(params);
    const orderBy = buildOrderBy(params.sortBy, params.order);

    if (params.search === undefined) {
      return this.findPage(where, orderBy, params, skip);
    }

    return this.findPageBySearch(where, orderBy, params, params.search, skip);
  }

  private async findPage(
    where: Prisma.ProductWhereInput,
    orderBy: Prisma.ProductOrderByWithRelationInput[],
    params: ListProductsQuery,
    skip: number,
  ): Promise<ProductList> {
    const [total, data] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: params.limit,
      }),
    ]);

    return toProductList(data, total, params);
  }

  private async findPageBySearch(
    where: Prisma.ProductWhereInput,
    orderBy: Prisma.ProductOrderByWithRelationInput[],
    params: ListProductsQuery,
    search: string,
    skip: number,
  ): Promise<ProductList> {
    const rows = await this.prisma.product.findMany({ where, orderBy });
    const filtered = rows.filter((product) => matchesSearch(product.name, search));
    const data = filtered.slice(skip, skip + params.limit);

    return toProductList(data, filtered.length, params);
  }
}

function buildWhere(params: ListProductsQuery): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};

  if (params.category !== undefined) {
    where.category = params.category;
  }

  const price: Prisma.FloatFilter = {};
  if (params.minPrice !== undefined) {
    price.gte = params.minPrice;
  }
  if (params.maxPrice !== undefined) {
    price.lte = params.maxPrice;
  }
  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    where.price = price;
  }

  return where;
}

function buildOrderBy(
  sortBy: ProductSortField,
  order: ProductSortOrder,
): Prisma.ProductOrderByWithRelationInput[] {
  const tieBreaker: Prisma.ProductOrderByWithRelationInput = { id: order };

  if (sortBy === 'name') {
    return [{ name: order }, tieBreaker];
  }

  if (sortBy === 'price') {
    return [{ price: order }, tieBreaker];
  }

  return [{ createdAt: order }, tieBreaker];
}

function matchesSearch(name: string, search: string): boolean {
  return name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'));
}

function toProductList(data: Product[], total: number, params: ListProductsQuery): ProductList {
  return {
    data,
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.ceil(total / params.limit),
  };
}
