import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { parseQuoteOrderDto } from "./quote-order.dto";
import type { QuoteResult } from "./quote-order.dto";

@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post("quote")
  @HttpCode(HttpStatus.OK)
  quote(@Body() body: unknown): QuoteResult {
    return this.ordersService.quote(parseQuoteOrderDto(body));
  }
}
