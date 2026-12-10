import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductInput, ListProductsQuery } from './products.validation';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateProductInput) {
    return this.prisma.product.create({ data });
  }

  async findAll(q: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = {};
    // No SQLite, LIKE (usado por "contains") ignora maiúsculas/minúsculas em ASCII.
    if (q.search) where.name = { contains: q.search };
    if (q.category) where.category = q.category;
    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      where.price = {
        ...(q.minPrice !== undefined && { gte: q.minPrice }),
        ...(q.maxPrice !== undefined && { lte: q.maxPrice }),
      };
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        // id como desempate para paginação estável
        orderBy: [{ [q.sortBy]: q.order }, { id: q.order }],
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
