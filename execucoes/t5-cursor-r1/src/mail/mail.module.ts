import { Global, Module } from '@nestjs/common';
import { DevEmailsController } from './dev-emails.controller';
import { MailService } from './mail.service';

@Global()
@Module({
  controllers: [DevEmailsController],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
