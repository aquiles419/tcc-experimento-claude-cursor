import { Global, Module } from '@nestjs/common';
import { DevController } from './dev.controller';
import { MailboxService } from './mailbox.service';

@Global()
@Module({
  controllers: [DevController],
  providers: [MailboxService],
  exports: [MailboxService],
})
export class DevModule {}
