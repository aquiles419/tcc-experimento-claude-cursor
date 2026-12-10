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

export class CreateProductDto {
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price: number;

  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  stock?: number;
}
