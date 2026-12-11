import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseEmail } from '../common/email';
import {
  PASSWORD_TOO_SHORT_MESSAGE,
  hashPassword,
  isValidPassword,
} from '../common/password';
import { PrismaService } from '../prisma/prisma.service';

export interface PublicUser {
  id: number;
  email: string;
}

const INVALID_EMAIL_MESSAGE = 'E-mail inválido.';
const EMAIL_IN_USE_MESSAGE = 'E-mail já cadastrado.';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(email: unknown, password: unknown): Promise<PublicUser> {
    const parsedEmail = parseEmail(email);
    if (!parsedEmail) {
      throw new BadRequestException(INVALID_EMAIL_MESSAGE);
    }

    if (!isValidPassword(password)) {
      throw new BadRequestException(PASSWORD_TOO_SHORT_MESSAGE);
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          email: parsedEmail,
          password: hashPassword(password),
        },
        select: {
          id: true,
          email: true,
        },
      });

      return user;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(EMAIL_IN_USE_MESSAGE);
      }
      throw error;
    }
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}
