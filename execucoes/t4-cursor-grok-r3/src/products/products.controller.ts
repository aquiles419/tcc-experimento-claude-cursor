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
import {
  parseCreateProductBody,
  parseListProductsQuery,
} from './products.validation';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: unknown) {
    const input = parseCreateProductBody(body);
    return this.productsService.create(input);
  }

  @Get()
  findAll(@Query() query: Record<string, unknown>) {
    const params = parseListProductsQuery(query);
    return this.productsService.findAll(params);
  }
}
