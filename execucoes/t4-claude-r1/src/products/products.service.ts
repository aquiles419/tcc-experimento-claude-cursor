import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductInput, ListProductsQuery } from './products.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateProductInput) {
    return this.prisma.product.create({ data: input });
  }

  async list(q: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = {};
    if (q.search) where.name = { contains: q.search };
    if (q.category) where.category = q.category;
    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      where.price = {
        ...(q.minPrice !== undefined && { gte: q.minPrice }),
        ...(q.maxPrice !== undefined && { lte: q.maxPrice }),
      };
    }

    // id como desempate mantém a paginação estável.
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      { [q.sortBy]: q.order },
      { id: q.order },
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
}
