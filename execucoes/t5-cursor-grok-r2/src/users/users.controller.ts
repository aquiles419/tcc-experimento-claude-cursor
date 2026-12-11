import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { PublicUser, UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @HttpCode(201)
  create(
    @Body() body: Record<string, unknown> | undefined,
  ): Promise<PublicUser> {
    const payload = body ?? {};
    return this.usersService.create(payload.email, payload.password);
  }
}
