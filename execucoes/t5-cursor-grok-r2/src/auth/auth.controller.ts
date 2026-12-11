import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  login(
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<{ message: string }> {
    const payload = body ?? {};
    return this.authService.login(payload.email, payload.password);
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<{ message: string }> {
    const payload = body ?? {};
    return this.authService.forgotPassword(payload.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<{ message: string }> {
    const payload = body ?? {};
    return this.authService.resetPassword(payload.token, payload.newPassword);
  }
}
