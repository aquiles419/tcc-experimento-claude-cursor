import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() body: { email?: unknown; password?: unknown },
  ): Promise<{ id: number; email: string }> {
    return this.usersService.create(body?.email, body?.password);
  }
}
