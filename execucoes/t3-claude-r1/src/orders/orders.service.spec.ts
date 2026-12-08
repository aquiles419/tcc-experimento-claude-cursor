import { BadRequestException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { parseQuoteRequest } from "./quote-request.validator";

describe("OrdersService", () => {
  const service = new OrdersService();
  const quote = (body: unknown) => service.quote(parseQuoteRequest(body));
  const item = (price: number, quantity = 1) => ({ price, quantity });

  it("cliente regular sem desconto", () => {
    expect(quote({ items: [item(10, 3)], customerType: "regular" })).toEqual({
      subtotal: 30,
      discount: 0,
      total: 30,
    });
  });

  it("vip ganha 15%", () => {
    expect(quote({ items: [item(100)], customerType: "vip" })).toEqual({
      subtotal: 100,
      discount: 15,
      total: 85,
    });
  });

  it("subtotal >= 500 ganha 5%", () => {
    expect(quote({ items: [item(250, 2)], customerType: "regular" })).toEqual({
      subtotal: 500,
      discount: 25,
      total: 475,
    });
  });

  it("cupom PRIMEIRA vale com subtotal >= 100", () => {
    expect(
      quote({
        items: [item(100)],
        customerType: "regular",
        coupon: "PRIMEIRA",
      }),
    ).toEqual({ subtotal: 100, discount: 20, total: 80 });
  });

  it("cupom PRIMEIRA é ignorado com subtotal < 100", () => {
    expect(
      quote({
        items: [item(99.99)],
        customerType: "regular",
        coupon: "PRIMEIRA",
      }),
    ).toEqual({ subtotal: 99.99, discount: 0, total: 99.99 });
  });

  it("limita o desconto a 30% do subtotal", () => {
    // vip 15% + 5% + 20 fixos = 20% + 20 -> 30% de 100 = 30 (sem cap seria 35)
    expect(
      quote({ items: [item(100)], customerType: "vip", coupon: "PRIMEIRA" }),
    ).toEqual({ subtotal: 100, discount: 30, total: 70 });
    // vip + bulk + cupom sobre 500: 15% + 5% + 20 = 120 < 150
    expect(
      quote({ items: [item(500)], customerType: "vip", coupon: "PRIMEIRA" }),
    ).toEqual({ subtotal: 500, discount: 120, total: 380 });
  });

  it("arredonda para 2 casas", () => {
    expect(quote({ items: [item(0.1, 3)], customerType: "vip" })).toEqual({
      subtotal: 0.3,
      discount: 0.05,
      total: 0.25,
    });
  });

  it.each([
    [
      "cupom desconhecido",
      { items: [item(10)], customerType: "regular", coupon: "XYZ" },
    ],
    [
      "cupom em minúsculas",
      { items: [item(200)], customerType: "regular", coupon: "primeira" },
    ],
    ["cupom vazio", { items: [item(10)], customerType: "regular", coupon: "" }],
    [
      "cupom não texto",
      { items: [item(10)], customerType: "regular", coupon: 5 },
    ],
    ["sem items", { customerType: "regular" }],
    ["items vazio", { items: [], customerType: "regular" }],
    ["price zero", { items: [item(0)], customerType: "regular" }],
    ["price negativo", { items: [item(-1)], customerType: "regular" }],
    [
      "price string",
      { items: [{ price: "10", quantity: 1 }], customerType: "regular" },
    ],
    ["quantity zero", { items: [item(10, 0)], customerType: "regular" }],
    [
      "quantity fracionária",
      { items: [item(10, 1.5)], customerType: "regular" },
    ],
    ["item nulo", { items: [null], customerType: "regular" }],
    ["customerType inválido", { items: [item(10)], customerType: "gold" }],
    ["sem customerType", { items: [item(10)] }],
    ["corpo ausente", undefined],
  ])("retorna 400 para %s", (_nome, body) => {
    expect(() => quote(body)).toThrow(BadRequestException);
  });
});
