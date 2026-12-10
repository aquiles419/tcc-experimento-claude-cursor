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

export class UpdateProductDto {
  @IsProvided()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @IsProvided()
  @IsNumber()
  @IsPositive()
  price?: number;

  @IsProvided()
  @IsInt()
  @Min(0)
  stock?: number;
}
