import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  PipeTransform,
  Patch,
  Post,
} from '@nestjs/common';
import { Product } from '@prisma/client';
import { ProductsService } from './products.service';
import type { CreateProductDto, UpdateProductDto } from './product.validation';
import { validateCreate, validateUpdate } from './product.validation';

class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException('id deve ser numérico');
    }
    return Number(value);
  }
}

class CreateProductPipe implements PipeTransform<unknown, CreateProductDto> {
  transform(value: unknown): CreateProductDto {
    return validateCreate(value);
  }
}

class UpdateProductPipe implements PipeTransform<unknown, UpdateProductDto> {
  transform(value: unknown): UpdateProductDto {
    return validateUpdate(value);
  }
}

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  create(
    @Body(new CreateProductPipe()) dto: CreateProductDto,
  ): Promise<Product> {
    return this.productsService.create(dto);
  }

  @Get()
  findAll(): Promise<Product[]> {
    return this.productsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', new ParseIdPipe()) id: number): Promise<Product> {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseIdPipe()) id: number,
    @Body(new UpdateProductPipe()) dto: UpdateProductDto,
  ): Promise<Product> {
    return this.productsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', new ParseIdPipe()) id: number): Promise<void> {
    return this.productsService.remove(id);
  }
}
