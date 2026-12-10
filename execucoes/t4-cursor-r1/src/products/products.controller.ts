import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { parseCreateProduct, parseListQuery } from './products.validation';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    try {
      return this.productsService.create(parseCreateProduct(body));
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  @Get()
  findAll(@Query() query: Record<string, unknown>) {
    let parsed;
    try {
      parsed = parseListQuery(query);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    return this.productsService.findAll(parsed);
  }
}
