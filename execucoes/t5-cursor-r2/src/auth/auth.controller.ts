import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { bodyOf, normalizeEmail, requirePassword } from '../common/validation';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown) {
    const b = bodyOf(body);
    const password = typeof b.password === 'string' ? b.password : '';
    await this.auth.login(normalizeEmail(b.email), password);
    return { message: 'Login realizado com sucesso.' };
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() body: unknown) {
    return this.auth.forgotPassword(normalizeEmail(bodyOf(body).email));
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() body: unknown) {
    const b = bodyOf(body);
    if (typeof b.token !== 'string' || !b.token) {
      throw new BadRequestException('Token inválido');
    }
    const newPassword = requirePassword(b.newPassword, 'A nova senha');
    return this.auth.resetPassword(b.token, newPassword);
  }
}
