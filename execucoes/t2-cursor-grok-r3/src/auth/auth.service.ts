import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { isEmail } from 'class-validator';
import bcrypt from 'bcryptjs';
import { JWT_EXPIRES_IN_SECONDS } from './auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { PublicUser } from './auth.types';
import { PrismaService } from '../prisma/prisma.service';

const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas';
const BCRYPT_SALT_ROUNDS = 10;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const email = typeof dto.email === 'string' ? dto.email.trim() : '';
    const password = dto.password;

    if (!isEmail(email) || typeof password !== 'string' || password.length < 8) {
      throw new BadRequestException(
        'E-mail inválido ou senha com menos de 8 caracteres',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: { email, password: passwordHash },
        select: { id: true, email: true },
      });

      return { id: user.id, email: user.email };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('E-mail já cadastrado');
      }

      throw error;
    }
  }

  async login(dto: LoginDto): Promise<{ access_token: string }> {
    const email = typeof dto.email === 'string' ? dto.email.trim() : '';
    const password = typeof dto.password === 'string' ? dto.password : '';

    const user = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : null;

    const passwordMatches =
      user !== null && password.length > 0
        ? await bcrypt.compare(password, user.password)
        : false;

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const access_token = await this.jwtService.signAsync(
      { sub: user.id, email: user.email },
      { expiresIn: JWT_EXPIRES_IN_SECONDS },
    );

    return { access_token };
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    return { id: user.id, email: user.email };
  }
}
