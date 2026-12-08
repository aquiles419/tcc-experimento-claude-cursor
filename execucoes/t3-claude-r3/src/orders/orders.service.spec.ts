import { BadRequestException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { parseQuoteOrderDto } from "./quote-order.dto";

describe("OrdersService", () => {
  const service = new OrdersService();
  const item = (price: number, quantity = 1) => ({ price, quantity });

  it("cliente regular sem desconto", () => {
    expect(
      service.quote({ items: [item(10, 3)], customerType: "regular" }),
    ).toEqual({ subtotal: 30, discount: 0, total: 30 });
  });

  it("vip ganha 15%", () => {
    expect(service.quote({ items: [item(200)], customerType: "vip" })).toEqual({
      subtotal: 200,
      discount: 30,
      total: 170,
    });
  });

  it("subtotal >= 500 ganha mais 5%", () => {
    expect(
      service.quote({ items: [item(250, 2)], customerType: "regular" }),
    ).toEqual({ subtotal: 500, discount: 25, total: 475 });
  });

  it("vip com subtotal alto soma 20%", () => {
    expect(service.quote({ items: [item(500)], customerType: "vip" })).toEqual({
      subtotal: 500,
      discount: 100,
      total: 400,
    });
  });

  it("PRIMEIRA vale com subtotal >= 100", () => {
    expect(
      service.quote({
        items: [item(100)],
        customerType: "regular",
        coupon: "PRIMEIRA",
      }),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
  });

  it("PRIMEIRA é ignorado com subtotal < 100", () => {
    expect(
      service.quote({
        items: [item(99.99)],
        customerType: "regular",
        coupon: "PRIMEIRA",
      }),
    ).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it("cupom desconhecido lança BadRequest", () => {
    expect(() =>
      service.quote({
        items: [item(100)],
        customerType: "regular",
        coupon: "OUTRO",
      }),
    ).toThrow(BadRequestException);
  });

  it("limita o desconto a 30% do subtotal", () => {
    expect(
      service.quote({
        items: [item(100)],
        customerType: "vip",
        coupon: "PRIMEIRA",
      }),
    ).toEqual({ subtotal: 100, discount: 30, total: 70 });
  });

  it("arredonda para 2 casas", () => {
    expect(
      service.quote({ items: [item(0.07, 3)], customerType: "vip" }),
    ).toEqual({ subtotal: 0.21, discount: 0.03, total: 0.18 });
  });
});

describe("parseQuoteOrderDto", () => {
  const valid = { items: [{ price: 10, quantity: 1 }], customerType: "vip" };

  it("aceita corpo válido", () => {
    expect(parseQuoteOrderDto(valid).customerType).toBe("vip");
  });

  it.each([
    ["corpo ausente", undefined],
    ["items vazio", { ...valid, items: [] }],
    ["items não é lista", { ...valid, items: "x" }],
    ["price zero", { ...valid, items: [{ price: 0, quantity: 1 }] }],
    ["price negativo", { ...valid, items: [{ price: -1, quantity: 1 }] }],
    ["price string", { ...valid, items: [{ price: "10", quantity: 1 }] }],
    ["quantity zero", { ...valid, items: [{ price: 1, quantity: 0 }] }],
    [
      "quantity fracionária",
      { ...valid, items: [{ price: 1, quantity: 1.5 }] },
    ],
    ["item nulo", { ...valid, items: [null] }],
    ["customerType inválido", { ...valid, customerType: "gold" }],
    ["customerType ausente", { items: valid.items }],
    ["coupon não texto", { ...valid, coupon: 5 }],
  ])("rejeita: %s", (_nome, body) => {
    expect(() => parseQuoteOrderDto(body)).toThrow(BadRequestException);
  });
});
