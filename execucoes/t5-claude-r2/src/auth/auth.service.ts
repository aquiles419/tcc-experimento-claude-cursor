import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../dev/mail.service';
import {
  isValidPassword,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  UsersService,
} from '../users/users.service';
import { hashPassword, verifyPassword } from './password.util';

export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.';

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly mail: MailService,
  ) {}

  async login(email: unknown, password: unknown): Promise<void> {
    const normalized = normalizeEmail(email);
    const user = normalized ? await this.users.findByEmail(normalized) : null;
    // Compara sempre um hash, para não revelar se o e-mail existe pelo tempo de resposta.
    this.dummyHash ??= hashPassword('senha-inexistente');
    const hash = user?.password ?? (await this.dummyHash);
    const ok =
      typeof password === 'string' && (await verifyPassword(password, hash));
    if (!user || !ok) throw new UnauthorizedException('Credenciais inválidas');
  }

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    const normalized = normalizeEmail(email);
    const user = normalized ? await this.users.findByEmail(normalized) : null;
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
          `Você solicitou a redefinição de senha. Use o código abaixo em até 15 minutos:\n` +
          `token=${token}`,
      });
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
    const passwordHash = await hashPassword(newPassword);

    const ok = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Consumo atômico: só um pedido consegue marcar o token como usado.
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
        data: { password: passwordHash },
      });
      // Invalida quaisquer outros tokens pendentes do usuário.
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    });
    if (!ok) throw new BadRequestException('Token inválido ou expirado');
    return { message: 'Senha redefinida com sucesso.' };
  }
}
