import { Controller, Get, Query } from '@nestjs/common';
import { Email, MailService } from './mail.service';

@Controller('dev/emails')
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Get()
  list(@Query('to') to?: unknown): Email[] {
    if (typeof to !== 'string') return [];
    return this.mail.findByRecipient(to);
  }
}
