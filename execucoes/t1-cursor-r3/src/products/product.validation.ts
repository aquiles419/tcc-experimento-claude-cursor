import { BadRequestException } from '@nestjs/common';

export interface CreateProductDto {
  name: string;
  price: number;
  stock?: number;
}

export type UpdateProductDto = Partial<CreateProductDto>;

export const MAX_INT32 = 2147483647;
const ALLOWED_FIELDS = ['name', 'price', 'stock'];

type Data = Record<string, unknown>;

function checkName(v: unknown): string | null {
  return typeof v === 'string' && v.length >= 3 && v.length <= 100
    ? null
    : 'name deve ser um texto de 3 a 100 caracteres';
}

function checkPrice(v: unknown): string | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
    ? null
    : 'price deve ser um número maior que zero';
}

function checkStock(v: unknown): string | null {
  return typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= 0 &&
    v <= MAX_INT32
    ? null
    : 'stock deve ser um inteiro maior ou igual a zero';
}

const CHECKS: Record<string, (v: unknown) => string | null> = {
  name: checkName,
  price: checkPrice,
  stock: checkStock,
};
const REQUIRED_FIELDS = ['name', 'price'];

function collectErrors(data: Data, partial: boolean): string[] {
  const errors: string[] = [];
  const unknown = Object.keys(data).filter((k) => !ALLOWED_FIELDS.includes(k));
  if (unknown.length > 0) {
    errors.push(`Campos não permitidos: ${unknown.join(', ')}`);
  }
  for (const field of ALLOWED_FIELDS) {
    if (data[field] !== undefined) {
      const error = CHECKS[field](data[field]);
      if (error) errors.push(error);
    } else if (!partial && REQUIRED_FIELDS.includes(field)) {
      errors.push(`${field} é obrigatório`);
    }
  }
  return errors;
}

function validate(body: unknown, partial: boolean): UpdateProductDto {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException(
      'O corpo da requisição deve ser um objeto JSON',
    );
  }
  const data = body as Data;
  const errors = collectErrors(data, partial);
  if (errors.length > 0) {
    throw new BadRequestException(errors);
  }
  const result: UpdateProductDto = {};
  if (data.name !== undefined) result.name = data.name as string;
  if (data.price !== undefined) result.price = data.price as number;
  if (data.stock !== undefined) result.stock = data.stock as number;
  return result;
}

export function validateCreate(body: unknown): CreateProductDto {
  return validate(body, false) as CreateProductDto;
}

export function validateUpdate(body: unknown): UpdateProductDto {
  return validate(body, true);
}
