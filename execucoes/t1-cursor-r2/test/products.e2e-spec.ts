import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { AppModule } from "./../src/app.module";

describe("Products (e2e)", () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("executa o CRUD completo", async () => {
    const http = () => request(app.getHttpServer());

    const created = await http()
      .post("/products")
      .send({ name: "Teclado", price: 99.9 })
      .expect(201);
    expect(created.body).toMatchObject({
      name: "Teclado",
      price: 99.9,
      stock: 0,
    });
    expect(created.body.createdAt).toBeDefined();
    const id = created.body.id as number;

    await http().get("/products").expect(200);
    await http().get(`/products/${id}`).expect(200);
    const patched = await http()
      .patch(`/products/${id}`)
      .send({ stock: 5 })
      .expect(200);
    expect(patched.body).toMatchObject({ name: "Teclado", stock: 5 });

    await http().delete(`/products/${id}`).expect(204);
    await http().get(`/products/${id}`).expect(404);
    await http().patch(`/products/${id}`).send({ stock: 1 }).expect(404);
    await http().delete(`/products/${id}`).expect(404);
  });

  it("rejeita dados inválidos", async () => {
    const http = () => request(app.getHttpServer());
    await http().post("/products").send({ name: "ab", price: 1 }).expect(400);
    await http().post("/products").send({ name: "abc", price: 0 }).expect(400);
    await http()
      .post("/products")
      .send({ name: "abc", price: 1, stock: -1 })
      .expect(400);
    await http()
      .post("/products")
      .send({ name: "abc", price: 1, stock: 1.5 })
      .expect(400);
    await http()
      .post("/products")
      .send({ name: "abc", price: 1, x: 1 })
      .expect(400);
    await http().patch("/products/1").send({ name: null }).expect(400);
    await http().patch("/products/1").send({ id: 3 }).expect(400);
    await http().get("/products/abc").expect(400);
  });
});
