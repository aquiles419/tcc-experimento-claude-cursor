import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface SentEmail {
  to: string;
  subject: string;
  body: string;
}

/** Caixa de saída simulada: os e-mails ficam salvos no banco. */
@Injectable()
export class EmailsService {
  constructor(private readonly prisma: PrismaService) {}

  async send(email: SentEmail): Promise<void> {
    await this.prisma.email.create({ data: email });
  }

  async listFor(to: string): Promise<SentEmail[]> {
    return this.prisma.email.findMany({
      where: { to },
      orderBy: { id: 'asc' },
      select: { to: true, subject: true, body: true },
    });
  }
}
