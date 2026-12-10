import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface OutboxEmail {
  to: string;
  subject: string;
  body: string;
}

@Injectable()
export class EmailsService {
  constructor(private readonly prisma: PrismaService) {}

  async send(email: OutboxEmail): Promise<void> {
    await this.prisma.email.create({ data: email });
  }

  async listByRecipient(to: string): Promise<OutboxEmail[]> {
    const emails = await this.prisma.email.findMany({
      where: { to },
      orderBy: { id: "asc" },
    });
    return emails.map(({ to, subject, body }) => ({ to, subject, body }));
  }
}
