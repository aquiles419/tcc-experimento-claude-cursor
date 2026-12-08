import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";

const BCRYPT_ROUNDS = 10;
// Hash descartável para equalizar o tempo de resposta quando o usuário não existe.
const DUMMY_HASH = bcrypt.hashSync("dummy-password", BCRYPT_ROUNDS);

export interface PublicUser {
  id: number;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async register(email: string, password: string): Promise<PublicUser> {
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    try {
      const user = await this.prisma.user.create({
        data: { email: this.normalizeEmail(email), password: hash },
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

  async login(
    email: unknown,
    password: unknown,
  ): Promise<{ access_token: string }> {
    if (typeof email !== "string" || typeof password !== "string") {
      throw new UnauthorizedException("Credenciais inválidas");
    }
    const user = await this.prisma.user.findUnique({
      where: { email: this.normalizeEmail(email) },
    });
    const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    if (!user || !valid) {
      throw new UnauthorizedException("Credenciais inválidas");
    }
    const access_token = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
    });
    return { access_token };
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
