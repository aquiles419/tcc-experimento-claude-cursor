import { Controller, Get, Query } from '@nestjs/common';
import { MailboxService } from './mailbox.service';

@Controller('dev')
export class DevController {
  constructor(private readonly mailbox: MailboxService) {}

  @Get('emails')
  list(@Query('to') to?: string | string[]) {
    const address = Array.isArray(to) ? to[0] : to;
    if (typeof address !== 'string') return [];
    return this.mailbox.findByRecipient(address);
  }
}
