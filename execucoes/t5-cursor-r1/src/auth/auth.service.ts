import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import {
  isValidEmail,
  isValidPassword,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
} from '../users/users.service';
import { hashPassword, verifyPassword } from './password.util';

export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.';

// Hash fictício para equalizar o tempo de resposta quando o usuário não existe.
const DUMMY_HASH = `${'00'.repeat(16)}:${'00'.repeat(64)}`;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async login(email: unknown, password: unknown): Promise<{ message: string }> {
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

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    if (isValidEmail(email)) {
      const user = await this.prisma.user.findUnique({
        where: { email: normalizeEmail(email) },
      });
      if (user) {
        const token = randomBytes(32).toString('hex');
        await this.prisma.passwordResetToken.create({
          data: {
            tokenHash: hashToken(token),
            userId: user.id,
            expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
          },
        });
        this.mail.send({
          to: user.email,
          subject: 'Redefinição de senha',
          body:
            'Recebemos um pedido para redefinir sua senha. ' +
            'Use o token abaixo (válido por 15 minutos, uso único):\n' +
            `token=${token}`,
        });
      }
    }
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    token: unknown,
    newPassword: unknown,
  ): Promise<{ message: string }> {
    if (typeof token !== 'string' || token.length === 0) {
      throw new BadRequestException('Token inválido ou expirado');
    }
    if (!isValidPassword(newPassword)) {
      throw new BadRequestException(
        `A nova senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
      );
    }
    const tokenHash = hashToken(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    const now = new Date();
    if (!record || record.usedAt || record.expiresAt <= now) {
      throw new BadRequestException('Token inválido ou expirado');
    }

    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      // Consumo atômico: só um pedido concorrente consegue marcar como usado.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Token inválido ou expirado');
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { password: passwordHash },
      });
      // Invalida os demais tokens pendentes do usuário.
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
    });
    return { message: 'Senha redefinida com sucesso' };
  }
}
