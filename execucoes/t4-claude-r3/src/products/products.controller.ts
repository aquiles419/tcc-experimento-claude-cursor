import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  create(@Body() body: unknown) {
    return this.products.create(body);
  }

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.products.list(query);
  }
}
