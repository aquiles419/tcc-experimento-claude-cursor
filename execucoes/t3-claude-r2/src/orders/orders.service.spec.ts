import { BadRequestException } from "@nestjs/common";
import { OrdersService, QuoteRequest } from "./orders.service";

describe("OrdersService", () => {
  const service = new OrdersService();
  const req = (
    price: number,
    customerType: "regular" | "vip" = "regular",
    coupon?: string,
    quantity = 1,
  ): QuoteRequest => ({ items: [{ price, quantity }], customerType, coupon });

  it("cliente regular sem desconto", () => {
    expect(service.quote(req(50, "regular", undefined, 2))).toEqual({
      subtotal: 100,
      discount: 0,
      total: 100,
    });
  });

  it("vip ganha 15%", () => {
    expect(service.quote(req(100, "vip"))).toEqual({
      subtotal: 100,
      discount: 15,
      total: 85,
    });
  });

  it("subtotal >= 500 ganha 5% extra", () => {
    expect(service.quote(req(500))).toEqual({
      subtotal: 500,
      discount: 25,
      total: 475,
    });
  });

  it("PRIMEIRA vale com subtotal >= 100 e é ignorado abaixo", () => {
    expect(service.quote(req(100, "regular", "PRIMEIRA")).discount).toBe(20);
    expect(service.quote(req(99.99, "regular", "PRIMEIRA")).discount).toBe(0);
  });

  it("cupom desconhecido lança 400", () => {
    expect(() => service.quote(req(100, "regular", "XYZ"))).toThrow(
      BadRequestException,
    );
  });

  it("limita o desconto a 30% do subtotal", () => {
    // vip 15% + 5% + 20 fixo = 20% + 20 -> 1000*0.2+20 = 220 (<300)
    expect(service.quote(req(1000, "vip", "PRIMEIRA")).discount).toBe(220);
    // 100 vip + cupom: 15 + 20 = 35 -> teto 30
    expect(service.quote(req(100, "vip", "PRIMEIRA"))).toEqual({
      subtotal: 100,
      discount: 30,
      total: 70,
    });
  });

  it("arredonda para 2 casas", () => {
    expect(service.quote(req(33.333, "vip", undefined, 3))).toEqual({
      subtotal: 100,
      discount: 15,
      total: 85,
    });
    expect(service.quote(req(10.01, "vip"))).toEqual({
      subtotal: 10.01,
      discount: 1.5,
      total: 8.51,
    });
  });

  describe("parseQuoteRequest", () => {
    const valid = {
      items: [{ price: 10, quantity: 2 }],
      customerType: "vip",
    };

    it("aceita corpo válido", () => {
      expect(service.parseQuoteRequest(valid)).toEqual({
        items: [{ price: 10, quantity: 2 }],
        customerType: "vip",
        coupon: undefined,
      });
    });

    it.each([
      ["corpo nulo", null],
      ["items ausente", { customerType: "vip" }],
      ["items vazio", { ...valid, items: [] }],
      ["item não objeto", { ...valid, items: [1] }],
      ["price zero", { ...valid, items: [{ price: 0, quantity: 1 }] }],
      ["price negativo", { ...valid, items: [{ price: -1, quantity: 1 }] }],
      ["price string", { ...valid, items: [{ price: "10", quantity: 1 }] }],
      ["quantity zero", { ...valid, items: [{ price: 1, quantity: 0 }] }],
      [
        "quantity fracionária",
        { ...valid, items: [{ price: 1, quantity: 1.5 }] },
      ],
      ["customerType inválido", { ...valid, customerType: "gold" }],
      ["customerType ausente", { items: valid.items }],
      ["coupon não texto", { ...valid, coupon: 5 }],
    ])("rejeita %s", (_nome, body) => {
      expect(() => service.parseQuoteRequest(body)).toThrow(
        BadRequestException,
      );
    });
  });
});
