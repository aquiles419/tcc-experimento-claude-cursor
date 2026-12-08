import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const email = 'e2e-auth@example.com';

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('registra, sem expor senha', async () => {
    const res = await http()
      .post('/auth/register')
      .send({ email, password: 'senha-forte-1' })
      .expect(201);
    expect(Object.keys(res.body).sort()).toEqual(['email', 'id']);
  });

  it('400 para e-mail inválido e senha curta', async () => {
    await http()
      .post('/auth/register')
      .send({ email: 'x', password: 'senha-forte-1' })
      .expect(400);
    await http()
      .post('/auth/register')
      .send({ email: 'a@b.com', password: '1234567' })
      .expect(400);
  });

  it('409 para e-mail duplicado', async () => {
    await http()
      .post('/auth/register')
      .send({ email, password: 'senha-forte-1' })
      .expect(409);
  });

  it('login, me e rejeições', async () => {
    await http()
      .post('/auth/login')
      .send({ email, password: 'errada-123' })
      .expect(401);
    await http()
      .post('/auth/login')
      .send({ email: 'nao@existe.com', password: 'senha-forte-1' })
      .expect(401);
    const login = await http()
      .post('/auth/login')
      .send({ email, password: 'senha-forte-1' })
      .expect(200);
    const token = login.body.access_token as string;
    expect(token).toBeDefined();
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString(),
    );
    expect(payload.exp - payload.iat).toBe(3600);

    const me = await http()
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(Object.keys(me.body).sort()).toEqual(['email', 'id']);

    await http().get('/auth/me').expect(401);
    await http()
      .get('/auth/me')
      .set('Authorization', 'Bearer invalido')
      .expect(401);
  });
});
