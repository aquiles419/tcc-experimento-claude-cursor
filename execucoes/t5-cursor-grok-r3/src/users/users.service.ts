import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { hashPassword } from '../common/password-hasher';
import { assertMinPassword, assertValidEmail } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    email: unknown,
    password: unknown,
  ): Promise<{ id: number; email: string }> {
    assertValidEmail(email);
    assertMinPassword(password);

    try {
      return await this.prisma.user.create({
        data: {
          email,
          password: hashPassword(password),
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
        throw new ConflictException('E-mail já cadastrado.');
      }
      this.logger.error('Falha ao cadastrar usuário');
      throw new InternalServerErrorException();
    }
  }
}
