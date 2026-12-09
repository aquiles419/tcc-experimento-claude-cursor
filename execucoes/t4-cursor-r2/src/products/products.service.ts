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

  async findAll(query: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = {};

    if (query.search !== undefined) {
      // No SQLite o `contains` vira LIKE, que ignora maiúsculas/minúsculas.
      where.name = { contains: query.search };
    }
    if (query.category !== undefined) {
      where.category = query.category;
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {
        ...(query.minPrice !== undefined && { gte: query.minPrice }),
        ...(query.maxPrice !== undefined && { lte: query.maxPrice }),
      };
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      { [query.sortBy]: query.order },
    ];
    if (query.sortBy !== 'createdAt') {
      orderBy.push({ createdAt: 'desc' });
    }
    // Desempate estável para paginação consistente.
    orderBy.push({ id: query.order });

    const [total, data] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      data,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }
}
