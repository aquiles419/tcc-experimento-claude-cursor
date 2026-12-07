import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { AppModule } from "./../src/app.module";

interface ProductBody {
  id: number;
  name: string;
  price: number;
  stock: number;
  createdAt: string;
}

describe("Products (e2e)", () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const asProduct = (body: unknown) => body as ProductBody;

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

  it("executa o fluxo completo do CRUD", async () => {
    const created = await http()
      .post("/products")
      .send({ name: "Teclado", price: 99.9 })
      .expect(201);
    const product = asProduct(created.body);
    expect(product).toMatchObject({ name: "Teclado", price: 99.9, stock: 0 });
    expect(product.createdAt).toBeDefined();
    const id = product.id;

    const list = await http().get("/products").expect(200);
    expect((list.body as ProductBody[]).some((p) => p.id === id)).toBe(true);

    await http().get(`/products/${id}`).expect(200);

    const patched = await http()
      .patch(`/products/${id}`)
      .send({ stock: 5 })
      .expect(200);
    expect(asProduct(patched.body)).toMatchObject({
      name: "Teclado",
      stock: 5,
    });

    await http().delete(`/products/${id}`).expect(204);
    await http().get(`/products/${id}`).expect(404);
    await http().delete(`/products/${id}`).expect(404);
    await http().patch(`/products/${id}`).send({ stock: 1 }).expect(404);
  });

  it("rejeita dados inválidos com 400", async () => {
    const bad = [
      {},
      { name: "ab", price: 1 },
      { name: "a".repeat(101), price: 1 },
      { name: "Valido", price: 0 },
      { name: "Valido", price: -1 },
      { name: "Valido", price: "10" },
      { name: "Valido", price: 1, stock: -1 },
      { name: "Valido", price: 1, stock: 1.5 },
      { name: "Valido", price: 1, extra: "x" },
      { name: "Valido", price: 1, id: 10 },
    ];
    for (const body of bad) {
      await http().post("/products").send(body).expect(400);
    }
  });

  it("valida PATCH e ids", async () => {
    const res = await http()
      .post("/products")
      .send({ name: "Mouse", price: 10 })
      .expect(201);
    const { id } = asProduct(res.body);
    await http().patch(`/products/${id}`).send({ name: "x" }).expect(400);
    await http().patch(`/products/${id}`).send({ price: 0 }).expect(400);
    await http().patch(`/products/${id}`).send({ foo: 1 }).expect(400);
    await http().patch(`/products/${id}`).send({ name: null }).expect(400);
    await http().get("/products/abc").expect(400);
    await http().patch("/products/abc").send({}).expect(400);
    await http().delete("/products/abc").expect(400);
    await http().get("/products/999999").expect(404);
  });
});
