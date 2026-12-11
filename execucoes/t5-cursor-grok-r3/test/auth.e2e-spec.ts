import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { FORGOT_PASSWORD_MESSAGE } from '../src/auth/auth.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Redefinição de senha', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  function uniqueEmail(): string {
    return `user-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
  }

  async function createUser(
    email: string,
    password: string,
  ): Promise<request.Response> {
    return request(app.getHttpServer())
      .post('/users')
      .send({ email, password });
  }

  it('cadastra usuário sem devolver a senha', async () => {
    const email = uniqueEmail();
    const password = '12345678';
    const response = await createUser(email, password);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number) as number,
      email,
    });
    expect(JSON.stringify(response.body)).not.toContain(password);
  });

  it('rejeita e-mail inválido e senha curta e impede e-mail duplicado', async () => {
    const email = uniqueEmail();
    const password = '12345678';

    await request(app.getHttpServer())
      .post('/users')
      .send({ email: 'nao-e-email', password })
      .expect(400);

    await request(app.getHttpServer())
      .post('/users')
      .send({ email, password: '1234567' })
      .expect(400);

    const created = await createUser(email, password);
    expect(created.status).toBe(201);
    await request(app.getHttpServer())
      .post('/users')
      .send({ email, password })
      .expect(409);
  });

  it('autentica credenciais corretas e recusa as incorretas', async () => {
    const email = uniqueEmail();
    const password = '12345678';
    const created = await createUser(email, password);
    expect(created.status).toBe(201);

    const success = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect(success.status).toBe(200);
    expect(JSON.stringify(success.body)).not.toContain(password);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: '00000000' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: uniqueEmail(), password })
      .expect(401);
  });

  it('responde a mesma mensagem genérica e só enfileira e-mail para contas existentes', async () => {
    const email = uniqueEmail();
    const password = '12345678';
    const created = await createUser(email, password);
    expect(created.status).toBe(201);

    const existing = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email });
    const missing = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: uniqueEmail() });

    expect(existing.status).toBe(200);
    expect(missing.status).toBe(200);
    expect(existing.body).toEqual(missing.body);
    expect(existing.body).toEqual({ message: FORGOT_PASSWORD_MESSAGE });
    expect(JSON.stringify(existing.body)).not.toContain(password);
    expect(JSON.stringify(existing.body)).not.toContain('token=');

    const inbox = await request(app.getHttpServer())
      .get('/dev/emails')
      .query({ to: email });
    expect(inbox.status).toBe(200);
    expect(inbox.body).toEqual([
      {
        to: email,
        subject: expect.any(String) as string,
        body: expect.stringMatching(/token=[a-f0-9]+/) as string,
      },
    ]);
    expect(JSON.stringify(inbox.body)).not.toContain(password);

    const empty = await request(app.getHttpServer())
      .get('/dev/emails')
      .query({ to: 'inexistente@example.com' });
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual([]);
  });

  it('redefine a senha uma única vez e recusa token inválido, expirado ou senha curta', async () => {
    const email = uniqueEmail();
    const password = '12345678';
    const newPassword = '87654321';
    const created = await createUser(email, password);
    expect(created.status).toBe(201);

    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(200);

    const inbox = await request(app.getHttpServer())
      .get('/dev/emails')
      .query({ to: email })
      .expect(200);
    const body = (inbox.body as { body: string }[])[0]?.body ?? '';
    const token = /token=([a-f0-9]+)/.exec(body)?.[1];
    expect(token).toBeDefined();

    const stored = await prisma.passwordResetToken.findUnique({
      where: { token },
    });
    expect(stored).not.toBeNull();
    const ttl = (stored?.expiresAt.getTime() ?? 0) - Date.now();
    expect(ttl).toBeGreaterThan(15 * 60 * 1000 - 5000);
    expect(ttl).toBeLessThanOrEqual(15 * 60 * 1000);

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: 'nao-existe', newPassword })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: '1234567' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    const reset = await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword });
    expect(reset.status).toBe(200);
    expect(JSON.stringify(reset.body)).not.toContain(newPassword);
    expect(JSON.stringify(reset.body)).not.toContain(password);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: newPassword })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: '11223344' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: newPassword })
      .expect(200);
  });

  it('recusa token expirado sem alterar a senha', async () => {
    const email = uniqueEmail();
    const password = '12345678';
    const created = await createUser(email, password);
    expect(created.status).toBe(201);
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(200);

    const inbox = await request(app.getHttpServer())
      .get('/dev/emails')
      .query({ to: email })
      .expect(200);
    const body = (inbox.body as { body: string }[])[0]?.body ?? '';
    const token = /token=([a-f0-9]+)/.exec(body)?.[1] ?? '';

    await prisma.passwordResetToken.update({
      where: { token },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: '87654321' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
  });
});
