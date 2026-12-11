import { Injectable } from '@nestjs/common';

export interface OutboundEmail {
  to: string;
  subject: string;
  body: string;
}

const outbox: OutboundEmail[] = [];

@Injectable()
export class MailService {
  send(email: OutboundEmail): void {
    outbox.push({
      to: email.to,
      subject: email.subject,
      body: email.body,
    });
  }

  findByRecipient(to: string): OutboundEmail[] {
    const target = to.trim().toLowerCase();
    return outbox
      .filter((email) => email.to.toLowerCase() === target)
      .map((email) => ({
        to: email.to,
        subject: email.subject,
        body: email.body,
      }));
  }
}
