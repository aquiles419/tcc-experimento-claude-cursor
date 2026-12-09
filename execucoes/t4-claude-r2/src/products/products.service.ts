import { Injectable } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductInput, ListProductsQuery } from './products.validation';

export interface PaginatedProducts {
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
    return this.prisma.product.create({ data: input });
  }

  async findAll(query: ListProductsQuery): Promise<PaginatedProducts> {
    const { search, category, minPrice, maxPrice, sortBy, order, page, limit } =
      query;

    const where: Prisma.ProductWhereInput = {};
    // No SQLite o LIKE (usado por "contains") já ignora maiúsculas/minúsculas.
    if (search) where.name = { contains: search };
    if (category) where.category = category;
    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {
        ...(minPrice !== undefined && { gte: minPrice }),
        ...(maxPrice !== undefined && { lte: maxPrice }),
      };
    }

    // "id" como critério de desempate mantém a paginação estável.
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      { [sortBy]: order },
      { id: order },
    ];

    const [total, data] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}
