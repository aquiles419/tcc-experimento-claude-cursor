import { Global, Module } from '@nestjs/common';
import { DevController } from './dev.controller';
import { MailService } from './mail.service';

@Global()
@Module({
  controllers: [DevController],
  providers: [MailService],
  exports: [MailService],
})
export class DevModule {}
