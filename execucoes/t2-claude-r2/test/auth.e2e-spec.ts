import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types";
import { AppModule } from "./../src/app.module";
import { PrismaService } from "./../src/prisma/prisma.service";

describe("Auth (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const email = `e2e-${Date.now()}@example.com`;
  const password = ["senha", "segura", Date.now()].join("-");

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  const server = () => app.getHttpServer();

  it("registra um usuário sem expor a senha", async () => {
    const res = await request(server())
      .post("/auth/register")
      .send({ email, password })
      .expect(201);
    expect(res.body as object).toEqual({ id: expect.any(Number) as number, email });
  });

  it("rejeita e-mail inválido e senha curta (400)", async () => {
    await request(server())
      .post("/auth/register")
      .send({ email: "x", password })
      .expect(400);
    await request(server())
      .post("/auth/register")
      .send({ email: "outro@example.com", password: "1234567" })
      .expect(400);
  });

  it("rejeita e-mail duplicado (409)", async () => {
    await request(server())
      .post("/auth/register")
      .send({ email, password })
      .expect(409);
  });

  it("faz login e acessa /auth/me", async () => {
    const login = await request(server())
      .post("/auth/login")
      .send({ email, password })
      .expect(200);
    const token = (login.body as { access_token: string }).access_token;
    expect(typeof token).toBe("string");
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    ) as { exp: number; iat: number };
    expect(payload.exp - payload.iat).toBe(3600);

    const me = await request(server())
      .get("/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(me.body as object).toEqual({ id: expect.any(Number) as number, email });
  });

  it("rejeita credenciais erradas (401)", async () => {
    await request(server())
      .post("/auth/login")
      .send({ email, password: `${password}-errada` })
      .expect(401);
    await request(server())
      .post("/auth/login")
      .send({ email: "naoexiste@example.com", password })
      .expect(401);
  });

  it("rejeita /auth/me sem token ou com token inválido (401)", async () => {
    await request(server()).get("/auth/me").expect(401);
    await request(server())
      .get("/auth/me")
      .set("Authorization", "Bearer invalido")
      .expect(401);
  });
});
