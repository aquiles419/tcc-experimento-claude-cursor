import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { OrdersService } from './orders.service';
import type { QuoteOrderResult } from './quote-order';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(@Body() body: unknown): QuoteOrderResult {
    return this.ordersService.quote(body);
  }
}
