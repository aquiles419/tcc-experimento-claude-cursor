import {
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsProvided } from './is-provided.decorator';

export class CreateProductDto {
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @IsNumber()
  @IsPositive()
  price!: number;

  @IsProvided()
  @IsInt()
  @Min(0)
  stock?: number;
}
