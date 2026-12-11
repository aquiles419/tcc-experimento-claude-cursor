import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import type { ProductListResponse, ProductResponse } from './products.types';
import {
  parseCreateProduct,
  parseListProductsQuery,
} from './products.validation';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: unknown): Promise<ProductResponse> {
    return this.productsService.create(parseCreateProduct(body));
  }

  @Get()
  findAll(@Query() query: Record<string, unknown>): Promise<ProductListResponse> {
    return this.productsService.findAll(parseListProductsQuery(query));
  }
}
