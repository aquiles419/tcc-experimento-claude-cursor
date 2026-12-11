import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { isValidEmail, normalizeEmail } from '../common/email.util';
import {
  hashPassword,
  isPasswordLongEnough,
  PASSWORD_TOO_SHORT_MESSAGE,
  verifyPassword,
} from '../common/password.util';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, você receberá instruções para redefinir a senha.';

const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas';
const INVALID_TOKEN_MESSAGE = 'Token inválido ou expirado';
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async login(
    email: unknown,
    password: unknown,
  ): Promise<{ message: string }> {
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    const passwordHash = user?.password ?? (await this.getDummyHash());
    const matches = await verifyPassword(password, passwordHash);

    if (!user || !matches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    return { message: 'Login realizado com sucesso' };
  }

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    if (typeof email === 'string') {
      const normalized = normalizeEmail(email);
      if (isValidEmail(normalized)) {
        await this.issueResetToken(normalized);
      }
    }

    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    token: unknown,
    newPassword: unknown,
  ): Promise<{ message: string }> {
    if (typeof newPassword !== 'string' || !isPasswordLongEnough(newPassword)) {
      throw new BadRequestException(PASSWORD_TOO_SHORT_MESSAGE);
    }
    if (typeof token !== 'string' || token.length === 0) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          token,
          used: false,
          expiresAt: { gt: now },
        },
        data: { used: true },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(INVALID_TOKEN_MESSAGE);
      }

      const resetToken = await tx.passwordResetToken.findUnique({
        where: { token },
      });
      if (!resetToken) {
        throw new BadRequestException(INVALID_TOKEN_MESSAGE);
      }

      try {
        await tx.user.update({
          where: { id: resetToken.userId },
          data: { password: passwordHash },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        ) {
          throw new BadRequestException(INVALID_TOKEN_MESSAGE);
        }
        throw error;
      }
    });

    return { message: 'Senha redefinida com sucesso' };
  }

  private async issueResetToken(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });
    if (!user) {
      return;
    }

    const token = randomBytes(32).toString('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });

    this.mailService.send({
      to: user.email,
      subject: 'Redefinição de senha',
      body: [
        'Recebemos uma solicitação para redefinir a sua senha.',
        `token=${token}`,
        'O token expira em 15 minutos e só pode ser usado uma vez.',
      ].join('\n'),
    });
  }

  private getDummyHash(): Promise<string> {
    this.dummyHashPromise ??= hashPassword('dummy-password-not-used');
    return this.dummyHashPromise;
  }
}
