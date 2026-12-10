import { Controller, Get, Query } from '@nestjs/common';
import { EmailsService } from './emails.service';

@Controller('dev')
export class DevController {
  constructor(private readonly emails: EmailsService) {}

  @Get('emails')
  list(@Query('to') to?: unknown) {
    if (typeof to !== 'string') return [];
    return this.emails.listFor(to.trim().toLowerCase());
  }
}
