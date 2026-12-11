import { Controller, Get, Query } from '@nestjs/common';
import { MailService, OutboundEmail } from '../mail/mail.service';

@Controller('dev')
export class DevController {
  constructor(private readonly mailService: MailService) {}

  @Get('emails')
  list(@Query('to') to?: string | string[]): OutboundEmail[] {
    return this.mailService.findByRecipient(readRecipient(to));
  }
}

function readRecipient(to: string | string[] | undefined): string {
  if (typeof to === 'string') {
    return to;
  }
  if (Array.isArray(to) && typeof to[0] === 'string') {
    return to[0];
  }
  return '';
}
