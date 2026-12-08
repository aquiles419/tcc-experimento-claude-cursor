import {
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  Length,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @Length(3, 100)
  name!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price!: number;

  // Opcional (padrão 0 no banco), mas null não é aceito.
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  stock?: number;
}
