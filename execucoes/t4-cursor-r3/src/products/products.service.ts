import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateProductInput, ListProductsQuery } from "./products.validation";

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateProductInput) {
    return this.prisma.product.create({ data: input });
  }

  async findAll(query: ListProductsQuery) {
    const { search, category, minPrice, maxPrice, sortBy, order, page, limit } =
      query;

    const price: Prisma.FloatFilter = {};
    if (minPrice !== undefined) price.gte = minPrice;
    if (maxPrice !== undefined) price.lte = maxPrice;

    const where: Prisma.ProductWhereInput = {
      ...(search ? { name: { contains: search } } : {}),
      ...(category !== undefined ? { category } : {}),
      ...(Object.keys(price).length ? { price } : {}),
    };

    // id como desempate para uma paginação estável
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
