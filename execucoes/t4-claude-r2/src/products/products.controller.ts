import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProductsService } from './products.service';
import { parseCreateProduct, parseListQuery } from './products.validation';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  create(@Body() body: unknown) {
    return this.productsService.create(parseCreateProduct(body));
  }

  @Get()
  findAll(@Query() query: Record<string, unknown>) {
    return this.productsService.findAll(parseListQuery(query));
  }
}
