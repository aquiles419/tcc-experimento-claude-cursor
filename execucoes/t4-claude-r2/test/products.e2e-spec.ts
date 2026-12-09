import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';

interface ListBody {
  data: { id: number; price: number; createdAt: string }[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.product.deleteMany();
    for (const [name, category, price] of [
      ['Notebook Gamer', 'eletronicos', 5000],
      ['Mouse gamer', 'perifericos', 150],
      ['Teclado', 'perifericos', 250],
      ['Cadeira', 'moveis', 800],
    ] as const) {
      await prisma.product.create({ data: { name, category, price } });
    }
  });

  afterAll(async () => {
    await prisma.product.deleteMany();
    await app.close();
  });

  const server = () => app.getHttpServer();

  it('cria produto', async () => {
    const res = await request(server())
      .post('/products')
      .send({ name: 'Monitor', category: 'eletronicos', price: 900 })
      .expect(201);
    expect(res.body).toMatchObject({
      id: expect.any(Number) as number,
      name: 'Monitor',
      price: 900,
      createdAt: expect.any(String) as string,
    });
  });

  it.each([
    {},
    { name: 'x', category: 'y' },
    { name: 'x', category: 'y', price: 0 },
    { name: 'x', category: 'y', price: -1 },
    { name: 'x', category: 'y', price: '10' },
    { name: '', category: 'y', price: 1 },
    { name: 'x', price: 1 },
  ])('rejeita corpo inválido %j', (body) =>
    request(server()).post('/products').send(body).expect(400),
  );

  it('lista com padrões', async () => {
    const res = await request(server()).get('/products').expect(200);
    expect(res.body).toMatchObject({
      total: 4,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect((res.body as ListBody).data).toHaveLength(4);
  });

  it('busca sem diferenciar maiúsculas', async () => {
    const res = await request(server()).get('/products?search=GAMER').expect(200);
    expect((res.body as ListBody).total).toBe(2);
  });

  it('filtra por categoria e faixa de preço (inclusive)', async () => {
    const res = await request(server())
      .get('/products?category=perifericos&minPrice=150&maxPrice=250')
      .expect(200);
    expect((res.body as ListBody).total).toBe(2);
  });

  it('ordena e pagina com total global', async () => {
    const res = await request(server())
      .get('/products?sortBy=price&order=asc&page=2&limit=3')
      .expect(200);
    expect(res.body).toMatchObject({ total: 4, page: 2, limit: 3, totalPages: 2 });
    expect((res.body as ListBody).data.map((p) => p.price)).toEqual([5000]);
  });

  it.each([
    'page=0',
    'page=abc',
    'page=1.5',
    'limit=0',
    'limit=101',
    'sortBy=foo',
    'order=up',
    'minPrice=abc',
    'maxPrice=',
    'minPrice=1&minPrice=2',
  ])('rejeita query inválida %s', (qs) =>
    request(server()).get(`/products?${qs}`).expect(400),
  );
});
