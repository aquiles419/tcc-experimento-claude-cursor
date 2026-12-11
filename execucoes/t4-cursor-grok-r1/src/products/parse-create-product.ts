import { BadRequestException } from '@nestjs/common';

export interface CreateProductInput {
  name: string;
  category: string;
  price: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequiredText(value: unknown, message: string): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(message);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new BadRequestException(message);
  }

  return trimmed;
}

export function parseCreateProduct(body: unknown): CreateProductInput {
  if (!isRecord(body)) {
    throw new BadRequestException('Dados inválidos');
  }

  const name = readRequiredText(body.name, 'Nome inválido');
  const category = readRequiredText(body.category, 'Categoria inválida');

  if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price <= 0) {
    throw new BadRequestException('Preço inválido');
  }

  return {
    name,
    category,
    price: body.price,
  };
}
