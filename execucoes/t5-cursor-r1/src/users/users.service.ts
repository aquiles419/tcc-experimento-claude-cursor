import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword } from '../auth/password.util';

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: unknown): email is string {
  return (
    typeof email === 'string' &&
    email.length <= 254 &&
    EMAIL_REGEX.test(email.trim())
  );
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
    if (!isValidEmail(email)) {
      throw new BadRequestException('E-mail inválido');
    }
    if (!isValidPassword(password)) {
      throw new BadRequestException(
        `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
      );
    }
    const normalized = normalizeEmail(email);
    const existing = await this.prisma.user.findUnique({
      where: { email: normalized },
    });
    if (existing) throw new ConflictException('E-mail já cadastrado');

    try {
      const user = await this.prisma.user.create({
        data: { email: normalized, password: await hashPassword(password) },
        select: { id: true, email: true },
      });
      return user;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw e;
    }
  }
}
