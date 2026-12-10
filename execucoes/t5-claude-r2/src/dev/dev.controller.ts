import { Controller, Get, Query } from '@nestjs/common';
import { MailService } from './mail.service';

@Controller('dev')
export class DevController {
  constructor(private readonly mail: MailService) {}

  @Get('emails')
  emails(@Query('to') to?: string | string[]) {
    const address = Array.isArray(to) ? to[0] : to;
    return this.mail.findByRecipient(address ?? '');
  }
}
