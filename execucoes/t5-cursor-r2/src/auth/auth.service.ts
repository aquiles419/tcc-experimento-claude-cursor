import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailsService } from '../dev/emails.service';
import { hashPassword, verifyPassword } from '../common/password';

const TOKEN_TTL_MS = 15 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.';

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emails: EmailsService,
  ) {}

  async login(email: string | null, password: string): Promise<void> {
    const user = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : null;
    // Hash fictício para manter o tempo de resposta parecido quando o usuário não existe.
    this.dummyHash ??= hashPassword('dummy-password');
    const ok = await verifyPassword(password, user?.password ?? (await this.dummyHash));
    if (!user || !ok) throw new UnauthorizedException('Credenciais inválidas');
  }

  async forgotPassword(email: string | null): Promise<{ message: string }> {
    const user = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : null;
    if (user) {
      const token = randomBytes(32).toString('hex');
      await this.prisma.$transaction([
        this.prisma.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        }),
        this.prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash: hashToken(token),
            expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
          },
        }),
      ]);
      await this.emails.send({
        to: user.email,
        subject: 'Redefinição de senha',
        body: `Use o token abaixo para redefinir sua senha. Ele vale por 15 minutos e só pode ser usado uma vez.\ntoken=${token}`,
      });
    }
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const now = new Date();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.usedAt || record.expiresAt <= now) {
      throw new BadRequestException('Token inválido, expirado ou já utilizado');
    }
    const password = await hashPassword(newPassword);
    try {
      await this.prisma.$transaction(async (tx) => {
        // Consumo atômico: apenas uma requisição consegue marcar o token como usado.
        const claimed = await tx.passwordResetToken.updateMany({
          where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (claimed.count !== 1) throw new BadRequestException();
        await tx.user.update({ where: { id: record.userId }, data: { password } });
        await tx.passwordResetToken.updateMany({
          where: { userId: record.userId, usedAt: null },
          data: { usedAt: now },
        });
      });
    } catch (e) {
      if (e instanceof BadRequestException) {
        throw new BadRequestException('Token inválido, expirado ou já utilizado');
      }
      throw e;
    }
    return { message: 'Senha redefinida com sucesso.' };
  }
}
