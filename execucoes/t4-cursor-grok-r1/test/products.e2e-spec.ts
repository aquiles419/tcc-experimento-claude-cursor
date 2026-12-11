import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

interface ProductBody {
  id: number;
  name: string;
  category: string;
  price: number;
  createdAt: string;
}

interface ProductListBody {
  data: ProductBody[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function parseJson(text: string): unknown {
  return JSON.parse(text) as unknown;
}

function isProduct(value: unknown): value is ProductBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'number' &&
    typeof record.name === 'string' &&
    typeof record.category === 'string' &&
    typeof record.price === 'number' &&
    typeof record.createdAt === 'string'
  );
}

function isProductList(value: unknown): value is ProductListBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.data) &&
    record.data.every((item) => isProduct(item)) &&
    typeof record.total === 'number' &&
    typeof record.page === 'number' &&
    typeof record.limit === 'number' &&
    typeof record.totalPages === 'number'
  );
}

function readProduct(text: string): ProductBody {
  const body = parseJson(text);
  if (!isProduct(body)) {
    throw new Error('Resposta de produto inválida');
  }
  return body;
}

function readProductList(text: string): ProductListBody {
  const body = parseJson(text);
  if (!isProductList(body)) {
    throw new Error('Resposta de listagem inválida');
  }
  return body;
}

describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = new PrismaClient();

  beforeEach(async () => {
    await prisma.product.deleteMany();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    await prisma.product.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria um produto e rejeita dados inválidos', async () => {
    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: '  Teclado  ', category: ' Periféricos ', price: 150.5 })
      .expect(201);

    const product = readProduct(created.text);
    expect(product).toMatchObject({
      name: 'Teclado',
      category: 'Periféricos',
      price: 150.5,
    });
    expect(product.id).toEqual(expect.any(Number));
    expect(new Date(product.createdAt).toISOString()).toBe(product.createdAt);

    await request(app.getHttpServer()).post('/products').send({}).expect(400);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: '   ', category: 'Roupas', price: 10 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Mouse', category: '', price: 10 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Mouse', category: 'Periféricos', price: 0 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Mouse', category: 'Periféricos', price: -5 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Mouse', category: 'Periféricos', price: '10' })
      .expect(400);
  });

  it('lista com busca, filtros, ordenação e paginação', async () => {
    const server = app.getHttpServer();
    await request(server).post('/products').send({ name: 'Camiseta Azul', category: 'Roupas', price: 40 }).expect(201);
    await request(server).post('/products').send({ name: 'Camiseta Verde', category: 'Roupas', price: 80 }).expect(201);
    await request(server)
      .post('/products')
      .send({ name: 'Camiseta Vermelha', category: 'Roupas', price: 60 })
      .expect(201);
    await request(server).post('/products').send({ name: 'Calça Jeans', category: 'Roupas', price: 120 }).expect(201);
    await request(server)
      .post('/products')
      .send({ name: 'Camiseta Social', category: 'Social', price: 70 })
      .expect(201);
    await request(server).post('/products').send({ name: 'Ação Especial', category: 'Livros', price: 25 }).expect(201);

    const emptyResponse = await request(server).get('/products').query({ category: 'Inexistente' }).expect(200);
    expect(readProductList(emptyResponse.text)).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });

    const filteredResponse = await request(server).get('/products').query({
      search: 'CAMISETA',
      category: 'Roupas',
      minPrice: 50,
      maxPrice: 100,
      sortBy: 'price',
      order: 'asc',
      page: 1,
      limit: 10,
    }).expect(200);
    const filtered = readProductList(filteredResponse.text);

    expect(filtered.total).toBe(2);
    expect(filtered.totalPages).toBe(1);
    expect(filtered.page).toBe(1);
    expect(filtered.limit).toBe(10);
    expect(filtered.data.map((product) => product.name)).toEqual(['Camiseta Vermelha', 'Camiseta Verde']);

    const pageResponse = await request(server).get('/products').query({
      search: 'camiseta',
      category: 'Roupas',
      minPrice: 50,
      maxPrice: 100,
      sortBy: 'price',
      order: 'asc',
      page: 2,
      limit: 1,
    }).expect(200);
    const page = readProductList(pageResponse.text);

    expect(page.total).toBe(2);
    expect(page.totalPages).toBe(2);
    expect(page.data).toHaveLength(1);
    expect(page.data[0]?.name).toBe('Camiseta Verde');

    const accent = readProductList((await request(server).get('/products').query({ search: 'AÇÃO' }).expect(200)).text);
    expect(accent.total).toBe(1);
    expect(accent.data[0]?.name).toBe('Ação Especial');

    const exactCategory = readProductList(
      (await request(server).get('/products').query({ category: 'roupas' }).expect(200)).text,
    );
    expect(exactCategory.total).toBe(0);

    const inclusive = readProductList(
      (await request(server).get('/products').query({ minPrice: 40, maxPrice: 40 }).expect(200)).text,
    );
    expect(inclusive.total).toBe(1);
    expect(inclusive.data[0]?.name).toBe('Camiseta Azul');

    const defaults = readProductList((await request(server).get('/products').expect(200)).text);
    expect(defaults.page).toBe(1);
    expect(defaults.limit).toBe(10);
    expect(defaults.total).toBe(6);
    expect(defaults.totalPages).toBe(1);
    expect(defaults.data[0]?.name).toBe('Ação Especial');
  });

  it('rejeita parâmetros de listagem inválidos', async () => {
    const server = app.getHttpServer();
    const cases = [
      { page: 0 },
      { page: -1 },
      { page: 'abc' },
      { page: 1.5 },
      { limit: 0 },
      { limit: 101 },
      { limit: -3 },
      { limit: '10.2' },
      { sortBy: 'id' },
      { order: 'ASC' },
      { minPrice: 'abc' },
      { maxPrice: '10a' },
      { minPrice: '' },
    ];

    for (const query of cases) {
      await request(server).get('/products').query(query).expect(400);
    }
  });
});
