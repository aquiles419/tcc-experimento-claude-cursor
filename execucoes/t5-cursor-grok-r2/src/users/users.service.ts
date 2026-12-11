import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isValidEmail, normalizeEmail } from '../common/email.util';
import {
  hashPassword,
  isPasswordLongEnough,
  PASSWORD_TOO_SHORT_MESSAGE,
} from '../common/password.util';
import { PrismaService } from '../prisma/prisma.service';

export type PublicUser = {
  id: number;
  email: string;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(email: unknown, password: unknown): Promise<PublicUser> {
    if (typeof email !== 'string' || !isValidEmail(normalizeEmail(email))) {
      throw new BadRequestException('E-mail inválido');
    }
    if (typeof password !== 'string' || !isPasswordLongEnough(password)) {
      throw new BadRequestException(PASSWORD_TOO_SHORT_MESSAGE);
    }

    const passwordHash = await hashPassword(password);

    try {
      return await this.prisma.user.create({
        data: {
          email: normalizeEmail(email),
          password: passwordHash,
        },
        select: {
          id: true,
          email: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw error;
    }
  }
}
