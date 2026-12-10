import { Controller, Get, Query } from '@nestjs/common';
import { Email, MailService } from './mail.service';

@Controller('dev')
export class DevEmailsController {
  constructor(private readonly mail: MailService) {}

  @Get('emails')
  list(@Query('to') to?: string | string[]): Email[] {
    if (typeof to !== 'string') return [];
    return this.mail.findByRecipient(to);
  }
}
