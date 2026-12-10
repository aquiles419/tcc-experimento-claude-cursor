import { Injectable } from '@nestjs/common';

export interface Email {
  to: string;
  subject: string;
  body: string;
}

/** Caixa de saída simulada: guarda os e-mails em memória. */
@Injectable()
export class MailService {
  private readonly outbox: Email[] = [];

  send(email: Email): void {
    this.outbox.push({ ...email });
  }

  findByRecipient(to: string): Email[] {
    const target = to.trim().toLowerCase();
    return this.outbox
      .filter((e) => e.to.toLowerCase() === target)
      .map((e) => ({ ...e }));
  }
}
