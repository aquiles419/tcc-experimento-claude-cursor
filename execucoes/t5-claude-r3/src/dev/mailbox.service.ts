import { Injectable } from '@nestjs/common';

export interface Email {
  to: string;
  subject: string;
  body: string;
}

@Injectable()
export class MailboxService {
  private readonly emails: Email[] = [];

  send(email: Email): void {
    this.emails.push(email);
  }

  findByRecipient(to: string): Email[] {
    const target = to.trim().toLowerCase();
    return this.emails
      .filter((e) => e.to.toLowerCase() === target)
      .map((e) => ({ to: e.to, subject: e.subject, body: e.body }));
  }
}
