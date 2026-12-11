import { Controller, Get, Query } from '@nestjs/common';
import { MailService, OutboundEmail } from './mail.service';

@Controller('dev')
export class DevMailController {
  constructor(private readonly mailService: MailService) {}

  @Get('emails')
  list(@Query('to') to?: string | string[]): OutboundEmail[] {
    const recipient = Array.isArray(to) ? to[0] : to;
    return this.mailService.listByRecipient(recipient);
  }
}
