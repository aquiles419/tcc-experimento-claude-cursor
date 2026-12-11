import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from '../common/password-hasher';
import { assertMinPassword } from '../common/validation';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.';

const INVALID_TOKEN_MESSAGE = 'Token inválido, expirado ou já utilizado.';
const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas.';

@Injectable()
export class AuthService {
  private readonly dummyPasswordHash = hashPassword(
    randomBytes(32).toString('hex'),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async login(
    email: unknown,
    password: unknown,
  ): Promise<{ message: string }> {
    const emailText = typeof email === 'string' ? email : '';
    const passwordText = typeof password === 'string' ? password : '';
    const user = await this.prisma.user.findUnique({
      where: { email: emailText },
    });
    const passwordMatches = verifyPassword(
      passwordText,
      user ? user.password : this.dummyPasswordHash,
    );

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    return { message: 'Login realizado com sucesso.' };
  }

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    if (typeof email === 'string' && email.length > 0) {
      const user = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true },
      });
      if (user) {
        await this.sendResetEmail(user);
      }
    }

    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    token: unknown,
    newPassword: unknown,
  ): Promise<{ message: string }> {
    assertMinPassword(newPassword);

    const normalizedToken = typeof token === 'string' ? token.trim() : '';
    if (!normalizedToken) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const now = new Date();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { token: normalizedToken },
    });

    if (
      !record ||
      record.usedAt !== null ||
      record.expiresAt.getTime() <= now.getTime()
    ) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const passwordHash = hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException(INVALID_TOKEN_MESSAGE);
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { password: passwordHash },
      });
    });

    return { message: 'Senha redefinida com sucesso.' };
  }

  private async sendResetEmail(user: {
    id: number;
    email: string;
  }): Promise<void> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await this.prisma.passwordResetToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt,
      },
    });
    this.mailService.send({
      to: user.email,
      subject: 'Redefinição de senha',
      body: [
        'Recebemos um pedido para redefinir a sua senha.',
        `token=${token}`,
        'Este token vale por 15 minutos e só pode ser usado uma vez.',
      ].join('\n'),
    });
  }
}
