import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  hashPassword,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
} from "../common/password";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    email: unknown,
    password: unknown,
  ): Promise<{ id: number; email: string }> {
    if (!isValidEmail(email)) {
      throw new BadRequestException("E-mail inválido");
    }
    if (!isValidPassword(password)) {
      throw new BadRequestException("A senha deve ter ao menos 8 caracteres");
    }
    const normalized = normalizeEmail(email);
    try {
      const user = await this.prisma.user.create({
        data: { email: normalized, password: await hashPassword(password) },
        select: { id: true, email: true },
      });
      return user;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      ) {
        throw new ConflictException("E-mail já cadastrado");
      }
      throw e;
    }
  }
}
