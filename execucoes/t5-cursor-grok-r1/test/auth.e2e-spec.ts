import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface EmailMessage {
  to: string;
  subject: string;
  body: string;
}

interface PublicUser {
  id: number;
  email: string;
}

function asUnknown(value: any): unknown {
  return value as unknown;
}

function uniqueEmail(): string {
  return `user-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function extractToken(body: string): string {
  const match = /token=([^\s&]+)/.exec(body);
  if (!match?.[1]) {
    throw new Error(`Token ausente no corpo: ${body}`);
  }
  return match[1];
}

function asPublicUser(value: unknown): PublicUser {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Resposta de usuário inválida');
  }
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'number' || typeof record.email !== 'string') {
    throw new Error('Resposta de usuário inválida');
  }
  if (Object.keys(record).some((key) => key !== 'id' && key !== 'email')) {
    throw new Error(`Resposta expôs campos além de id e email: ${Object.keys(record).join(',')}`);
  }
  return { id: record.id, email: record.email };
}

function asEmails(value: unknown): EmailMessage[] {
  if (!Array.isArray(value)) {
    throw new Error('Lista de e-mails inválida');
  }
  return value.map((item: unknown) => {
    if (typeof item !== 'object' || item === null) {
      throw new Error('E-mail inválido');
    }
    const record = item as Record<string, unknown>;
    if (
      typeof record.to !== 'string' ||
      typeof record.subject !== 'string' ||
      typeof record.body !== 'string'
    ) {
      throw new Error('E-mail inválido');
    }
    return { to: record.to, subject: record.subject, body: record.body };
  });
}

describe('Redefinição de senha (e2e)', () => {
  jest.setTimeout(30000);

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
    await prisma.passwordResetToken.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  function http() {
    return request(app.getHttpServer());
  }

  async function register(email: string, secret: string): Promise<request.Response> {
    return http().post('/users').send({ email, password: secret });
  }

  it('cadastra usuário sem devolver a senha e rejeita dados inválidos ou duplicados', async () => {
    const email = uniqueEmail();
    const secret = 'senha-segura';

    const created = await register(email, secret);
    expect(created.status).toBe(201);
    const createdUser = asPublicUser(asUnknown(created.body));
    expect(typeof createdUser.id).toBe('number');
    expect(createdUser.email).toBe(email);
    expect(JSON.stringify(asUnknown(created.body))).not.toContain(secret);

    const tooShort = await register(uniqueEmail(), 'curta');
    expect(tooShort.status).toBe(400);

    const invalidEmail = await register('nao-e-email', secret);
    expect(invalidEmail.status).toBe(400);

    const duplicate = await register(email, secret);
    expect(duplicate.status).toBe(409);
    expect(JSON.stringify(asUnknown(duplicate.body))).not.toContain(secret);
  });

  it('autentica credenciais corretas e rejeita as incorretas', async () => {
    const email = uniqueEmail();
    const secret = 'senha-segura';
    const wrongSecret = 'outra-senha';
    await register(email, secret);

    const success = await http().post('/auth/login').send({ email, password: secret });
    expect(success.status).toBe(200);
    const loggedUser = asPublicUser(asUnknown(success.body));
    expect(typeof loggedUser.id).toBe('number');
    expect(loggedUser.email).toBe(email);
    expect(JSON.stringify(asUnknown(success.body))).not.toContain(secret);

    const wrong = await http()
      .post('/auth/login')
      .send({ email, password: wrongSecret });
    expect(wrong.status).toBe(401);

    const unknownUser = await http()
      .post('/auth/login')
      .send({ email: uniqueEmail(), password: secret });
    expect(unknownUser.status).toBe(401);
  });

  it('envia o token uma única vez e mantém a mesma resposta do esqueci a senha', async () => {
    const email = uniqueEmail();
    const secret = 'senha-segura';
    const missingEmail = uniqueEmail();
    await register(email, secret);

    const known = await http().post('/auth/forgot-password').send({ email });
    const unknown = await http()
      .post('/auth/forgot-password')
      .send({ email: missingEmail });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(asUnknown(unknown.body)).toEqual(asUnknown(known.body));
    expect(JSON.stringify(asUnknown(known.body))).not.toContain(secret);
    expect(JSON.stringify(asUnknown(known.body))).not.toContain('token=');

    const inbox = await http().get('/dev/emails').query({ to: email });
    expect(inbox.status).toBe(200);
    const emails = asEmails(asUnknown(inbox.body));
    expect(emails).toHaveLength(1);
    expect(emails[0]?.to).toBe(email);
    expect(typeof emails[0]?.subject).toBe('string');
    expect(emails[0]?.subject.length).toBeGreaterThan(0);
    expect(emails[0]?.body).toContain('token=');
    expect(emails[0]?.body).not.toContain(secret);

    const empty = await http()
      .get('/dev/emails')
      .query({ to: 'ausente@example.com' });
    expect(empty.status).toBe(200);
    expect(asEmails(asUnknown(empty.body))).toEqual([]);
  });

  it('redefine a senha uma vez e recusa token inválido, expirado, reutilizado ou senha curta', async () => {
    const email = uniqueEmail();
    const secret = 'senha-segura';
    const nextSecret = 'senha-nova-123';
    const reusedSecret = 'outra-senha-123';
    const expiredSecret = 'senha-expirada-1';
    await register(email, secret);

    await http().post('/auth/forgot-password').send({ email });

    const inbox = await http().get('/dev/emails').query({ to: email });
    const emails = asEmails(asUnknown(inbox.body));
    const token = extractToken(emails[0]?.body ?? '');

    const short = await http()
      .post('/auth/reset-password')
      .send({ token, newPassword: 'curta' });
    expect(short.status).toBe(400);

    const invalid = await http()
      .post('/auth/reset-password')
      .send({ token: 'token-invalido', newPassword: nextSecret });
    expect(invalid.status).toBe(400);

    const reset = await http()
      .post('/auth/reset-password')
      .send({ token, newPassword: nextSecret });
    expect(reset.status).toBe(200);
    expect(JSON.stringify(asUnknown(reset.body))).not.toContain(nextSecret);
    expect(JSON.stringify(asUnknown(reset.body))).not.toContain(secret);

    const reused = await http()
      .post('/auth/reset-password')
      .send({ token, newPassword: reusedSecret });
    expect(reused.status).toBe(400);

    const oldLogin = await http()
      .post('/auth/login')
      .send({ email, password: secret });
    expect(oldLogin.status).toBe(401);

    const newLogin = await http()
      .post('/auth/login')
      .send({ email, password: nextSecret });
    expect(newLogin.status).toBe(200);
    expect(JSON.stringify(asUnknown(newLogin.body))).not.toContain(nextSecret);

    await http().post('/auth/forgot-password').send({ email });
    const secondInbox = await http().get('/dev/emails').query({ to: email });
    const secondEmails = asEmails(asUnknown(secondInbox.body));
    const secondToken = extractToken(secondEmails[secondEmails.length - 1]?.body ?? '');

    await prisma.passwordResetToken.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const expired = await http()
      .post('/auth/reset-password')
      .send({ token: secondToken, newPassword: expiredSecret });
    expect(expired.status).toBe(400);

    const stillCurrent = await http()
      .post('/auth/login')
      .send({ email, password: nextSecret });
    expect(stillCurrent.status).toBe(200);
  });
});
