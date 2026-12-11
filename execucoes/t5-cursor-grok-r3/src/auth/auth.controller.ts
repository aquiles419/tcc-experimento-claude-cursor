import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body() body: { email?: unknown; password?: unknown },
  ): Promise<{ message: string }> {
    return this.authService.login(body?.email, body?.password);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body() body: { email?: unknown },
  ): Promise<{ message: string }> {
    return this.authService.forgotPassword(body?.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Body() body: { token?: unknown; newPassword?: unknown },
  ): Promise<{ message: string }> {
    return this.authService.resetPassword(body?.token, body?.newPassword);
  }
}
