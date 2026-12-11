import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength } from 'class-validator';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class RegisterDto {
  @Transform(({ value }) => trimString(value))
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;
}
