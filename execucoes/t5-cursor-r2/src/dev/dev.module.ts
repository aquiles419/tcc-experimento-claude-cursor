import { Global, Module } from '@nestjs/common';
import { DevController } from './dev.controller';
import { EmailsService } from './emails.service';

@Global()
@Module({
  controllers: [DevController],
  providers: [EmailsService],
  exports: [EmailsService],
})
export class DevModule {}
