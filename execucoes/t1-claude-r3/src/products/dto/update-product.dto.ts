import {
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  Length,
  Min,
  ValidateIf,
} from 'class-validator';

// Todos os campos são opcionais, mas, se enviados, seguem as mesmas validações
// do cadastro (inclusive rejeitando null).
export class UpdateProductDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(3, 100)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  stock?: number;
}
