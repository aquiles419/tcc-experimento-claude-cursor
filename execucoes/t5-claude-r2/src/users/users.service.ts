import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword } from '../auth/password.util';

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function normalizeEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const value = email.trim().toLowerCase();
  if (value.length > 254 || !EMAIL_REGEX.test(value)) return null;
  return value;
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= MIN_PASSWORD_LENGTH;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    email: unknown,
    password: unknown,
  ): Promise<{ id: number; email: string }> {
    const normalized = normalizeEmail(email);
    if (!normalized) throw new BadRequestException('E-mail inválido');
    if (!isValidPassword(password)) {
      throw new BadRequestException(
        `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
      );
    }
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.user.create({
        data: { email: normalized, password: passwordHash },
        select: { id: true, email: true },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw e;
    }
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }
}
