import { Injectable } from '@nestjs/common';
import { isValidEmail, normalizeEmail } from '../common/email.util';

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

  findByRecipient(to: string | undefined): OutboundEmail[] {
    if (typeof to !== 'string') {
      return [];
    }

    const normalized = normalizeEmail(to);
    if (!isValidEmail(normalized)) {
      return [];
    }

    return this.emails
      .filter((email) => email.to === normalized)
      .map((email) => ({
        to: email.to,
        subject: email.subject,
        body: email.body,
      }));
  }
}
