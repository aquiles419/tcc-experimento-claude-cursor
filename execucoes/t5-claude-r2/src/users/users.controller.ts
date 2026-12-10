import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: { email?: unknown; password?: unknown } | undefined) {
    return this.users.create(body?.email, body?.password);
  }
}
