import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { parseCreateProduct, parseListQuery } from './products.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.products.create(parseCreateProduct(body));
  }

  @Get()
  list(@Query() query: unknown) {
    return this.products.list(parseListQuery(query));
  }
}
