import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailboxService } from '../dev/mailbox.service';
import {
  hashPassword,
  isValidPassword,
  normalizeEmail,
  verifyPassword,
} from './password';

const TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  // Hash fictício para igualar o tempo de resposta quando o usuário não existe.
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailbox: MailboxService,
  ) {}

  async login(email: unknown, password: unknown) {
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new UnauthorizedException('Credenciais inválidas');
    }
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    if (!user) {
      this.dummyHash ??= hashPassword('dummy-password');
      await verifyPassword(password, await this.dummyHash);
      throw new UnauthorizedException('Credenciais inválidas');
    }
    if (!(await verifyPassword(password, user.password))) {
      throw new UnauthorizedException('Credenciais inválidas');
    }
    return { message: 'Login realizado com sucesso' };
  }

  async forgotPassword(email: unknown) {
    if (typeof email === 'string') {
      const user = await this.prisma.user.findUnique({
        where: { email: normalizeEmail(email) },
      });
      if (user) {
        const token = randomBytes(32).toString('hex');
        await this.prisma.passwordResetToken.create({
          data: {
            tokenHash: sha256(token),
            userId: user.id,
            expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
          },
        });
        this.mailbox.send({
          to: user.email,
          subject: 'Redefinição de senha',
          body: `Use o token abaixo para redefinir sua senha (válido por 15 minutos).\ntoken=${token}`,
        });
      }
    }
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(token: unknown, newPassword: unknown) {
    if (typeof token !== 'string' || token.length === 0) {
      throw new BadRequestException('Token inválido, expirado ou já utilizado');
    }
    if (!isValidPassword(newPassword)) {
      throw new BadRequestException(
        'A nova senha deve ter ao menos 8 caracteres',
      );
    }
    const tokenHash = sha256(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    const now = new Date();
    if (!record || record.usedAt || record.expiresAt <= now) {
      throw new BadRequestException('Token inválido, expirado ou já utilizado');
    }
    const hashed = await hashPassword(newPassword);

    await this.prisma.$transaction(async (tx) => {
      // Consumo atômico: só um pedido concorrente consegue marcar o token.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException(
          'Token inválido, expirado ou já utilizado',
        );
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { password: hashed },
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
