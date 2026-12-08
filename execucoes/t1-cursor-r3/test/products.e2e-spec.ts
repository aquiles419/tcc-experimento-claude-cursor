import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

interface ProductBody {
  id: number;
  createdAt: string;
}

describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.product.deleteMany();
  });

  afterAll(async () => {
    await prisma.product.deleteMany();
    await app.close();
  });

  it('executa o CRUD completo', async () => {
    const http = request(app.getHttpServer());
    const created = await http
      .post('/products')
      .send({ name: 'Teclado', price: 99.9 })
      .expect(201);
    expect(created.body).toMatchObject({
      name: 'Teclado',
      price: 99.9,
      stock: 0,
    });
    const createdBody = created.body as ProductBody;
    expect(createdBody.createdAt).toBeDefined();
    const id = createdBody.id;

    const list = await http.get('/products').expect(200);
    expect(list.body).toHaveLength(1);
    await http.get(`/products/${id}`).expect(200);

    const updated = await http
      .patch(`/products/${id}`)
      .send({ stock: 5 })
      .expect(200);
    expect(updated.body).toMatchObject({ name: 'Teclado', stock: 5 });

    await http.delete(`/products/${id}`).expect(204);
    await http.get(`/products/${id}`).expect(404);
    await http.delete(`/products/${id}`).expect(404);
    await http.patch(`/products/${id}`).send({ stock: 1 }).expect(404);
  });

  it('valida entradas inválidas', async () => {
    const http = request(app.getHttpServer());
    const bad = [
      {},
      { name: 'ab', price: 1 },
      { name: 'a'.repeat(101), price: 1 },
      { name: 'Valido', price: 0 },
      { name: 'Valido', price: '10' },
      { name: 'Valido', price: 1, stock: -1 },
      { name: 'Valido', price: 1, stock: 1.5 },
      { name: 'Valido', price: 1, extra: true },
      { name: 'Valido', price: 1, id: 7 },
    ];
    for (const body of bad) {
      await http.post('/products').send(body).expect(400);
    }
    await http.get('/products/abc').expect(400);
    await http.patch('/products/abc').send({}).expect(400);
    await http.delete('/products/abc').expect(400);

    const res = await http.post('/products').send({ name: 'Mouse', price: 10 });
    const { id } = res.body as ProductBody;
    await http.patch(`/products/${id}`).send({ price: -1 }).expect(400);
    await http.patch(`/products/${id}`).send({ foo: 1 }).expect(400);
    await http.get('/products/99999999999').expect(404);
  });
});
