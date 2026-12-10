import {
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const isProvided = (_object: unknown, value: unknown): boolean =>
  value !== undefined;

export class UpdateProductDto {
  @ValidateIf(isProvided)
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ValidateIf(isProvided)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price?: number;

  @ValidateIf(isProvided)
  @IsInt()
  @Min(0)
  stock?: number;
}
