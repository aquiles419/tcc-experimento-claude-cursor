import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";

export type AuthenticatedRequest = Request & { user: { userId: number } };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [type, token] = (req.headers.authorization ?? "").split(" ");
    if (type?.toLowerCase() !== "bearer" || !token) {
      throw new UnauthorizedException();
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: number }>(token);
      if (typeof payload.sub !== "number") throw new Error("sub inválido");
      req.user = { userId: payload.sub };
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}
