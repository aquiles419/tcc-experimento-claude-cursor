import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import {
  hashPassword,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  verifyPassword,
} from "../common/password";
import { EmailsService } from "../dev/emails.service";
import { PrismaService } from "../prisma/prisma.service";

const TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  "Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.";

// Hash válido (scrypt) usado para equalizar o tempo quando o usuário não existe.
const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(64)}`;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emails: EmailsService,
  ) {}

  async login(email: unknown, password: unknown): Promise<{ message: string }> {
    if (typeof email !== "string" || typeof password !== "string") {
      throw new UnauthorizedException("Credenciais inválidas");
    }
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    const ok = await verifyPassword(password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) {
      throw new UnauthorizedException("Credenciais inválidas");
    }
    return { message: "Login realizado com sucesso" };
  }

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    if (isValidEmail(email)) {
      const normalized = normalizeEmail(email);
      const user = await this.prisma.user.findUnique({
        where: { email: normalized },
      });
      if (user) {
        const token = randomBytes(32).toString("hex");
        await this.prisma.passwordResetToken.create({
          data: {
            tokenHash: hashToken(token),
            userId: user.id,
            expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
          },
        });
        await this.emails.send({
          to: normalized,
          subject: "Redefinição de senha",
          body: `Use o token abaixo para redefinir sua senha (válido por 15 minutos):\ntoken=${token}`,
        });
      }
    }
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    token: unknown,
    newPassword: unknown,
  ): Promise<{ message: string }> {
    if (typeof token !== "string" || token.trim() === "") {
      throw new BadRequestException("Token inválido ou expirado");
    }
    if (!isValidPassword(newPassword)) {
      throw new BadRequestException(
        "A nova senha deve ter ao menos 8 caracteres",
      );
    }
    const tokenHash = hashToken(token.trim());
    const password = await hashPassword(newPassword);
    const now = new Date();

    const done = await this.prisma.$transaction(async (tx) => {
      // Consumo atômico: só um pedido concorrente consegue marcar como usado.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return false;
      const record = await tx.passwordResetToken.findUniqueOrThrow({
        where: { tokenHash },
      });
      await tx.user.update({
        where: { id: record.userId },
        data: { password },
      });
      // Invalida outros tokens pendentes do mesmo usuário.
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    });

    if (!done) throw new BadRequestException("Token inválido ou expirado");
    return { message: "Senha redefinida com sucesso" };
  }
}
