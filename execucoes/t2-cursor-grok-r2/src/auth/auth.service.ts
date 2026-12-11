import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import {
  BCRYPT_SALT_ROUNDS,
  MIN_PASSWORD_LENGTH,
} from './auth.constants';
import type { AuthCredentials, PublicUser } from './auth.types';
import { isValidEmail, normalizeEmail } from './auth.validation';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(body: unknown): Promise<PublicUser> {
    const { email, password } = this.parseRegister(body);
    const passwordHash = await hash(password, BCRYPT_SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: { email, password: passwordHash },
        select: { id: true, email: true },
      });
      return toPublicUser(user);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw error;
    }
  }

  async login(body: unknown): Promise<{ access_token: string }> {
    const credentials = this.parseLogin(body);
    const user = credentials
      ? await this.prisma.user.findUnique({
          where: { email: credentials.email },
          omit: { password: false },
        })
      : null;

    const passwordMatches =
      user !== null &&
      credentials !== null &&
      (await compare(credentials.password, user.password));

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const access_token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
    });

    return { access_token };
  }

  private parseRegister(body: unknown): AuthCredentials {
    const record = asRecord(body);
    const emailValue = record?.email;
    const passwordValue = record?.password;

    if (
      typeof emailValue !== 'string' ||
      !isValidEmail(normalizeEmail(emailValue))
    ) {
      throw new BadRequestException('E-mail inválido');
    }

    if (
      typeof passwordValue !== 'string' ||
      passwordValue.length < MIN_PASSWORD_LENGTH
    ) {
      throw new BadRequestException('A senha deve ter no mínimo 8 caracteres');
    }

    return {
      email: normalizeEmail(emailValue),
      password: passwordValue,
    };
  }

  private parseLogin(body: unknown): AuthCredentials | null {
    const record = asRecord(body);
    const emailValue = record?.email;
    const passwordValue = record?.password;

    if (typeof emailValue !== 'string' || typeof passwordValue !== 'string') {
      return null;
    }

    const email = normalizeEmail(emailValue);
    if (email.length === 0 || passwordValue.length === 0) {
      return null;
    }

    return { email, password: passwordValue };
  }
}

function toPublicUser(user: { id: number; email: string }): PublicUser {
  return { id: user.id, email: user.email };
}

function asRecord(body: unknown): Record<string, unknown> | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return null;
  }

  return body as Record<string, unknown>;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
