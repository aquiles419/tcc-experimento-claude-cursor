import {
  IsInt,
  IsNumber,
  IsPositive,
  IsString,
  Length,
  Min,
  ValidateIf,
} from "class-validator";

// Campos parciais: se presentes (inclusive null), devem seguir as mesmas validações.
const present = (_: unknown, value: unknown) => value !== undefined;

export class UpdateProductDto {
  @ValidateIf(present)
  @IsString()
  @Length(3, 100)
  name?: string;

  @ValidateIf(present)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  price?: number;

  @ValidateIf(present)
  @IsInt()
  @Min(0)
  stock?: number;
}
