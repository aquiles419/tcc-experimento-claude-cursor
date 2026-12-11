import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { getJwtSecret } from './auth.constants';
import { AuthUser } from './current-user.decorator';

interface JwtPayload {
  sub?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const id = this.parseUserId(payload.sub);
    if (id === null) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new UnauthorizedException();
    }

    return user;
  }

  private parseUserId(value: unknown): number | null {
    let id = Number.NaN;
    if (typeof value === 'number') {
      id = value;
    } else if (typeof value === 'string') {
      id = Number(value);
    }

    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }

    return id;
  }
}
