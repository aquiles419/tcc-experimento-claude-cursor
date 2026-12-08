import {
  IsInt,
  IsNumber,
  IsString,
  Length,
  Min,
  ValidateIf,
} from "class-validator";

const isDefined = (_: unknown, value: unknown) => value !== undefined;

export class UpdateProductDto {
  @ValidateIf(isDefined)
  @IsString()
  @Length(3, 100)
  name?: string;

  @ValidateIf(isDefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(Number.MIN_VALUE)
  price?: number;

  @ValidateIf(isDefined)
  @IsInt()
  @Min(0)
  stock?: number;
}
