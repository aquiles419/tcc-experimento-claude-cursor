import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { parseEmail } from '../common/email';
import {
  PASSWORD_TOO_SHORT_MESSAGE,
  hashPassword,
  isValidPassword,
  verifyPassword,
} from '../common/password';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { PublicUser } from '../users/users.service';

const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, você receberá instruções para redefinir a senha.';

const INVALID_CREDENTIALS_MESSAGE = 'Credenciais inválidas.';

const INVALID_TOKEN_MESSAGE = 'Token inválido, expirado ou já utilizado.';

const RESET_SUCCESS_MESSAGE = 'Senha redefinida com sucesso.';

const TOKEN_TTL_MS = 15 * 60 * 1000;

const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(32).toString('hex'));

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async login(email: unknown, password: unknown): Promise<PublicUser> {
    const parsedEmail = parseEmail(email);
    const user = parsedEmail
      ? await this.prisma.user.findUnique({ where: { email: parsedEmail } })
      : null;

    const passwordMatches =
      typeof password === 'string' &&
      verifyPassword(password, user?.password ?? DUMMY_PASSWORD_HASH);

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    return { id: user.id, email: user.email };
  }

  async forgotPassword(email: unknown): Promise<{ message: string }> {
    const parsedEmail = parseEmail(email);
    if (parsedEmail) {
      const user = await this.prisma.user.findUnique({
        where: { email: parsedEmail },
        select: { id: true, email: true },
      });

      if (user) {
        await this.issueResetToken(user.id, user.email);
      }
    }

    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    token: unknown,
    newPassword: unknown,
  ): Promise<{ message: string }> {
    if (!isValidPassword(newPassword)) {
      throw new BadRequestException(PASSWORD_TOO_SHORT_MESSAGE);
    }

    const rawToken = this.readToken(token);
    const tokenHash = hashToken(rawToken);
    const passwordHash = hashPassword(newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(INVALID_TOKEN_MESSAGE);
      }

      const record = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { userId: true },
      });

      if (!record) {
        throw new BadRequestException(INVALID_TOKEN_MESSAGE);
      }

      await tx.user.update({
        where: { id: record.userId },
        data: { password: passwordHash },
      });
    });

    return { message: RESET_SUCCESS_MESSAGE };
  }

  private async issueResetToken(userId: number, email: string): Promise<void> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

    await this.prisma.passwordResetToken.create({
      data: {
        tokenHash: hashToken(token),
        userId,
        expiresAt,
      },
    });

    this.mailService.send({
      to: email,
      subject: 'Redefinição de senha',
      body: [
        'Você solicitou a redefinição da sua senha.',
        `token=${token}`,
        'Este token vale por 15 minutos e só pode ser usado uma vez.',
      ].join('\n'),
    });
  }

  private readToken(token: unknown): string {
    if (typeof token !== 'string' || token.trim().length === 0) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE);
    }
    return token.trim();
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
