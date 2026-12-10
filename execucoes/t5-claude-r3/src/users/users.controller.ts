import { Body, Controller, Post } from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() body: { email?: unknown; password?: unknown } | undefined) {
    return this.users.create(body?.email, body?.password);
  }
}
