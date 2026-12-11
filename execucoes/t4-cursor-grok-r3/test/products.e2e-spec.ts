import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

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

describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.product.deleteMany();
  });

  afterEach(async () => {
    await prisma.product.deleteMany();
    await app.close();
  });

  async function createProduct(payload: {
    name: string;
    category: string;
    price: number;
  }): Promise<ProductBody> {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send(payload)
      .expect(201);
    return response.body as ProductBody;
  }

  it('creates a product and returns 201', async () => {
    const response = await request(app.getHttpServer())
      .post('/products')
      .send({ name: '  Mouse Gamer  ', category: ' Periféricos ', price: 150.5 })
      .expect(201);

    const body = response.body as ProductBody;
    expect(body).toEqual({
      id: expect.any(Number) as number,
      name: 'Mouse Gamer',
      category: 'Periféricos',
      price: 150.5,
      createdAt: expect.any(String) as string,
    });
    expect(Number.isNaN(Date.parse(body.createdAt))).toBe(false);
  });

  it.each([
    [{ category: 'X', price: 10 }, 'missing name'],
    [{ name: 'X', price: 10 }, 'missing category'],
    [{ name: 'X', category: 'Y' }, 'missing price'],
    [{ name: '', category: 'Y', price: 10 }, 'empty name'],
    [{ name: '   ', category: 'Y', price: 10 }, 'blank name'],
    [{ name: 'X', category: '', price: 10 }, 'empty category'],
    [{ name: 'X', category: 'Y', price: 0 }, 'zero price'],
    [{ name: 'X', category: 'Y', price: -1 }, 'negative price'],
    [{ name: 'X', category: 'Y', price: '10' }, 'string price'],
    [{ name: 1, category: 'Y', price: 10 }, 'numeric name'],
    [null, 'null body'],
    [[], 'array body'],
  ])('returns 400 for invalid body (%s)', async (payload) => {
    await request(app.getHttpServer())
      .post('/products')
      .send(payload)
      .expect(400);
  });

  it('lists products with search, filters, sorting and pagination', async () => {
    await createProduct({
      name: 'Cabo HDMI',
      category: 'Acessórios',
      price: 30,
    });
    await createProduct({
      name: 'mouse pad',
      category: 'Periféricos',
      price: 50,
    });
    await createProduct({
      name: 'Mouse Gamer',
      category: 'Periféricos',
      price: 150,
    });
    await createProduct({
      name: 'Teclado',
      category: 'Periféricos',
      price: 200,
    });
    await createProduct({
      name: 'Monitor',
      category: 'Eletrônicos',
      price: 1500,
    });

    const defaults = await request(app.getHttpServer())
      .get('/products')
      .expect(200);
    const defaultBody = defaults.body as ProductListBody;
    expect(defaultBody.total).toBe(5);
    expect(defaultBody.page).toBe(1);
    expect(defaultBody.limit).toBe(10);
    expect(defaultBody.totalPages).toBe(1);
    expect(defaultBody.data.map((product) => product.name)).toEqual([
      'Monitor',
      'Teclado',
      'Mouse Gamer',
      'mouse pad',
      'Cabo HDMI',
    ]);

    const search = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'MOUSE', sortBy: 'price', order: 'asc' })
      .expect(200);
    const searchBody = search.body as ProductListBody;
    expect(searchBody.total).toBe(2);
    expect(searchBody.data.map((product) => product.name)).toEqual([
      'mouse pad',
      'Mouse Gamer',
    ]);

    const category = await request(app.getHttpServer())
      .get('/products')
      .query({ category: 'Periféricos' })
      .expect(200);
    expect((category.body as ProductListBody).total).toBe(3);

    const otherCase = await request(app.getHttpServer())
      .get('/products')
      .query({ category: 'periféricos' })
      .expect(200);
    expect((otherCase.body as ProductListBody).total).toBe(0);

    const range = await request(app.getHttpServer())
      .get('/products')
      .query({ minPrice: 50, maxPrice: 200, sortBy: 'price', order: 'asc' })
      .expect(200);
    const rangeBody = range.body as ProductListBody;
    expect(rangeBody.total).toBe(3);
    expect(rangeBody.data.map((product) => product.price)).toEqual([
      50, 150, 200,
    ]);

    const combined = await request(app.getHttpServer())
      .get('/products')
      .query({
        search: 'mouse',
        category: 'Periféricos',
        minPrice: 100,
        maxPrice: 200,
      })
      .expect(200);
    const combinedBody = combined.body as ProductListBody;
    expect(combinedBody.total).toBe(1);
    expect(combinedBody.data[0]?.name).toBe('Mouse Gamer');

    const page = await request(app.getHttpServer())
      .get('/products')
      .query({ sortBy: 'price', order: 'asc', page: 2, limit: 2 })
      .expect(200);
    const pageBody = page.body as ProductListBody;
    expect(pageBody).toMatchObject({
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });
    expect(pageBody.data.map((product) => product.name)).toEqual([
      'Mouse Gamer',
      'Teclado',
    ]);

    const beyond = await request(app.getHttpServer())
      .get('/products')
      .query({ page: 9, limit: 2 })
      .expect(200);
    const beyondBody = beyond.body as ProductListBody;
    expect(beyondBody.data).toEqual([]);
    expect(beyondBody.total).toBe(5);
    expect(beyondBody.totalPages).toBe(3);

    const byName = await request(app.getHttpServer())
      .get('/products')
      .query({ sortBy: 'name', order: 'asc' })
      .expect(200);
    expect(
      (byName.body as ProductListBody).data.map((product) => product.name),
    ).toEqual(['Cabo HDMI', 'Monitor', 'Mouse Gamer', 'Teclado', 'mouse pad']);
  });

  it('searches names without distinguishing case, including accents', async () => {
    await createProduct({
      name: 'Café Especial',
      category: 'Bebidas',
      price: 18,
    });
    await createProduct({
      name: 'Água Mineral',
      category: 'Bebidas',
      price: 5,
    });

    const cafe = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'CAFÉ' })
      .expect(200);
    expect((cafe.body as ProductListBody).data.map((product) => product.name)).toEqual([
      'Café Especial',
    ]);

    const agua = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'água' })
      .expect(200);
    expect((agua.body as ProductListBody).data.map((product) => product.name)).toEqual([
      'Água Mineral',
    ]);

    const withoutAccent = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'agua' })
      .expect(200);
    expect((withoutAccent.body as ProductListBody).total).toBe(0);
  });

  it('counts every matching product across pages', async () => {
    for (let index = 1; index <= 15; index += 1) {
      await createProduct({
        name: `Produto ${index}`,
        category: index % 2 === 0 ? 'Par' : 'Ímpar',
        price: index,
      });
    }

    const response = await request(app.getHttpServer())
      .get('/products')
      .query({ category: 'Par', page: 1, limit: 3, sortBy: 'price', order: 'asc' })
      .expect(200);
    const body = response.body as ProductListBody;
    expect(body.total).toBe(7);
    expect(body.data).toHaveLength(3);
    expect(body.totalPages).toBe(3);
    expect(body.data.map((product) => product.price)).toEqual([2, 4, 6]);

    const searched = await request(app.getHttpServer())
      .get('/products')
      .query({
        search: 'PRODUTO',
        page: 2,
        limit: 4,
        sortBy: 'price',
        order: 'asc',
      })
      .expect(200);
    const searchedBody = searched.body as ProductListBody;
    expect(searchedBody.total).toBe(15);
    expect(searchedBody.totalPages).toBe(4);
    expect(searchedBody.data.map((product) => product.price)).toEqual([
      5, 6, 7, 8,
    ]);
  });

  it.each([
    ['page', '0'],
    ['page', '-1'],
    ['page', '1.5'],
    ['page', 'abc'],
    ['limit', '0'],
    ['limit', '101'],
    ['limit', '-5'],
    ['sortBy', 'id'],
    ['sortBy', 'NAME'],
    ['order', 'ASC'],
    ['order', 'up'],
    ['minPrice', 'abc'],
    ['maxPrice', '10abc'],
    ['minPrice', ''],
  ])('returns 400 for invalid query %s=%s', async (key, value) => {
    await request(app.getHttpServer())
      .get('/products')
      .query({ [key]: value })
      .expect(400);
  });

  it('accepts the maximum limit', async () => {
    const response = await request(app.getHttpServer())
      .get('/products')
      .query({ limit: 100, sortBy: 'name', order: 'desc' })
      .expect(200);
    expect(response.body).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 100,
      totalPages: 0,
    });
  });
});
