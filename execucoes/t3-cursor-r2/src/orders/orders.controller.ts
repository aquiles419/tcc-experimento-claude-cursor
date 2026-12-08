import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { OrdersService, type QuoteResponse } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('quote')
  @HttpCode(200)
  quote(@Body() body: unknown): QuoteResponse {
    return this.ordersService.quote(body);
  }
}
