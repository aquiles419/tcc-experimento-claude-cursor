import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  hashPassword,
  isValidPassword,
  normalizeEmail,
  verifyPassword,
} from './password';

export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.';

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

// Hash válido usado para igualar o tempo de resposta quando o usuário não existe.
const DUMMY_HASH = `${'00'.repeat(16)}:${'00'.repeat(64)}`;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async login(body: unknown): Promise<{ message: string }> {
    const { email, password } = (body ?? {}) as Record<string, unknown>;
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new UnauthorizedException('Credenciais inválidas');
    }
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    const ok = await verifyPassword(password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Credenciais inválidas');
    return { message: 'Login realizado com sucesso' };
  }

  async forgotPassword(body: unknown): Promise<{ message: string }> {
    const { email } = (body ?? {}) as Record<string, unknown>;
    if (typeof email === 'string') {
      const user = await this.prisma.user.findUnique({
        where: { email: normalizeEmail(email) },
      });
      if (user) {
        const token = randomBytes(32).toString('hex');
        await this.prisma.$transaction([
          // invalida tokens anteriores ainda pendentes
          this.prisma.passwordResetToken.updateMany({
            where: { userId: user.id, usedAt: null },
            data: { usedAt: new Date() },
          }),
          this.prisma.passwordResetToken.create({
            data: {
              tokenHash: hashToken(token),
              userId: user.id,
              expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
            },
          }),
        ]);
        this.mail.send({
          to: user.email,
          subject: 'Redefinição de senha',
          body: `Use o token abaixo para redefinir sua senha (válido por 15 minutos):\ntoken=${token}`,
        });
      }
    }
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(body: unknown): Promise<{ message: string }> {
    const { token, newPassword } = (body ?? {}) as Record<string, unknown>;
    if (typeof token !== 'string' || token.length === 0) {
      throw new BadRequestException('Token inválido ou expirado');
    }
    if (!isValidPassword(newPassword)) {
      throw new BadRequestException(
        'A nova senha deve ter ao menos 8 caracteres',
      );
    }
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record) throw new BadRequestException('Token inválido ou expirado');

    const password = await hashPassword(newPassword);
    const now = new Date();
    const consumed = await this.prisma.$transaction(async (tx) => {
      // consumo atômico: só um pedido concorrente consegue marcar como usado
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (count !== 1) return false;
      await tx.user.update({ where: { id: record.userId }, data: { password } });
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    });
    if (!consumed) throw new BadRequestException('Token inválido ou expirado');
    return { message: 'Senha redefinida com sucesso' };
  }
}
