import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { readBody } from '../common/body';
import { PublicUser, UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: unknown): Promise<PublicUser> {
    const payload = readBody(body);
    return this.usersService.create(payload.email, payload.password);
  }
}
