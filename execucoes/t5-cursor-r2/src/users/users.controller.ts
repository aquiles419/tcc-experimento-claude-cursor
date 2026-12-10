import { Body, Controller, Post } from '@nestjs/common';
import { UsersService } from './users.service';
import { bodyOf, requireEmail, requirePassword } from '../common/validation';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() body: unknown) {
    const b = bodyOf(body);
    const email = requireEmail(b.email);
    const password = requirePassword(b.password);
    return this.users.create(email, password);
  }
}
