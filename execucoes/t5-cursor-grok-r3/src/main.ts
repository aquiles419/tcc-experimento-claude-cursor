import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ensureDatabaseUrl } from './load-env';

ensureDatabaseUrl();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
