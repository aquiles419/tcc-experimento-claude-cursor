import { Injectable } from '@nestjs/common';

export type OutboundEmail = {
  to: string;
  subject: string;
  body: string;
};

@Injectable()
export class MailService {
  private readonly emails: OutboundEmail[] = [];

  send(email: OutboundEmail): void {
    this.emails.push({
      to: email.to,
      subject: email.subject,
      body: email.body,
    });
  }

  listByRecipient(to: string | undefined): OutboundEmail[] {
    if (!to) {
      return [];
    }

    return this.emails
      .filter((email) => email.to === to)
      .map((email) => ({
        to: email.to,
        subject: email.subject,
        body: email.body,
      }));
  }
}
