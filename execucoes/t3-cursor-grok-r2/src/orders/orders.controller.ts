import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { OrdersService, type QuoteResponse } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(@Body() body: unknown): QuoteResponse {
    return this.ordersService.quote(body);
  }
}
