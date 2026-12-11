import { Injectable } from '@nestjs/common';
import { parseQuoteRequest } from './parse-quote';
import { calculateQuote, type QuoteResponse } from './quote';

@Injectable()
export class OrdersService {
  quote(body: unknown): QuoteResponse {
    return calculateQuote(parseQuoteRequest(body));
  }
}
