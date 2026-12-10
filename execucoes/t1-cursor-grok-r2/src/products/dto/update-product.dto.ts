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

function isPresent(_: object, value: unknown): boolean {
  return value !== undefined;
}

export class UpdateProductDto {
  @ValidateIf(isPresent)
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ValidateIf(isPresent)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price?: number;

  @ValidateIf(isPresent)
  @IsInt()
  @Min(0)
  stock?: number;
}
