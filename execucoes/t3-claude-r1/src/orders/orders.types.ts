export const CUSTOMER_TYPES = ["regular", "vip"] as const;

export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export interface QuoteItem {
  price: number;
  quantity: number;
}

export interface QuoteRequest {
  items: QuoteItem[];
  customerType: CustomerType;
  coupon?: string;
}

export interface QuoteResponse {
  subtotal: number;
  discount: number;
  total: number;
}
