import {
  IsDefined,
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateProductDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsDefined()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDefined()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsDefined()
  @IsInt()
  @Min(0)
  stock?: number;
}
