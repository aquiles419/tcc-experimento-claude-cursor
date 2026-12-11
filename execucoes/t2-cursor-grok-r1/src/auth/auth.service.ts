import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { isEmail } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const PASSWORD_MIN_LENGTH = 8;
const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto = {}): Promise<AuthUser> {
    const email = this.parseEmail(dto.email);
    const password = dto.password;

    if (
      email === null ||
      typeof password !== 'string' ||
      password.length < PASSWORD_MIN_LENGTH
    ) {
      throw new BadRequestException(
        'E-mail inválido ou senha com menos de 8 caracteres',
      );
    }

    const alreadyRegistered = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (alreadyRegistered) {
      throw new ConflictException('E-mail já cadastrado');
    }

    const passwordHash = await hash(password, BCRYPT_ROUNDS);

    try {
      return await this.prisma.user.create({
        data: { email, password: passwordHash },
        select: { id: true, email: true },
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

  async login(dto: LoginDto = {}): Promise<{ access_token: string }> {
    const email = this.parseEmail(dto.email);
    const password = typeof dto.password === 'string' ? dto.password : '';

    const user =
      email === null
        ? null
        : await this.prisma.user.findUnique({ where: { email } });

    const passwordMatches = user
      ? await compare(password, user.password)
      : false;

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const access_token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
    });

    return { access_token };
  }

  private parseEmail(value: unknown): string | null {
    if (typeof value !== 'string' || !isEmail(value)) {
      return null;
    }

    return value;
  }
}
