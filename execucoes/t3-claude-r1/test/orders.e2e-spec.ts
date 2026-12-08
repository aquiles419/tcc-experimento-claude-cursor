import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { OrdersModule } from "../src/orders/orders.module";

describe("POST /orders/quote (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [OrdersModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("retorna 200 com a cotação", async () => {
    const res = await request(app.getHttpServer())
      .post("/orders/quote")
      .send({
        items: [{ price: 100, quantity: 1 }],
        customerType: "vip",
        coupon: "PRIMEIRA",
      })
      .expect(200);
    expect(res.body).toEqual({ subtotal: 100, discount: 30, total: 70 });
  });

  it("retorna 400 para cupom inválido", async () => {
    await request(app.getHttpServer())
      .post("/orders/quote")
      .send({
        items: [{ price: 100, quantity: 1 }],
        customerType: "regular",
        coupon: "FOO",
      })
      .expect(400);
  });

  it("retorna 400 para corpo inválido", async () => {
    await request(app.getHttpServer())
      .post("/orders/quote")
      .send({ items: [], customerType: "regular" })
      .expect(400);
  });
});
