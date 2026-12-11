import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { readBody } from '../common/body';
import { PublicUser } from '../users/users.service';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: unknown): Promise<PublicUser> {
    const payload = readBody(body);
    return this.authService.login(payload.email, payload.password);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() body: unknown): Promise<{ message: string }> {
    const payload = readBody(body);
    return this.authService.forgotPassword(payload.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() body: unknown): Promise<{ message: string }> {
    const payload = readBody(body);
    return this.authService.resetPassword(payload.token, payload.newPassword);
  }
}
