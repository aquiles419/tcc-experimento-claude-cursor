import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { OrdersService } from './orders.service';
import type { QuoteResponse } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('quote')
  @HttpCode(200)
  quote(@Body() body: unknown): QuoteResponse {
    const request = this.ordersService.parseQuoteRequest(body);
    return this.ordersService.quote(request);
  }
}
