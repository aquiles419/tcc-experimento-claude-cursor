import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: { email?: unknown; password?: unknown } | undefined) {
    await this.auth.login(body?.email, body?.password);
    return { message: 'Login realizado com sucesso.' };
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() body: { email?: unknown } | undefined) {
    return this.auth.forgotPassword(body?.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(
    @Body() body: { token?: unknown; newPassword?: unknown } | undefined,
  ) {
    return this.auth.resetPassword(body?.token, body?.newPassword);
  }
}
