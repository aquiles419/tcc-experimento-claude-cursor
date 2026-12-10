import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  hashPassword,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
} from '../auth/password';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(email: unknown, password: unknown) {
    if (!isValidEmail(email)) {
      throw new BadRequestException('E-mail inválido');
    }
    if (!isValidPassword(password)) {
      throw new BadRequestException('A senha deve ter ao menos 8 caracteres');
    }
    const normalized = normalizeEmail(email);
    const hashed = await hashPassword(password);
    try {
      const user = await this.prisma.user.create({
        data: { email: normalized, password: hashed },
        select: { id: true, email: true },
      });
      return user;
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
}
