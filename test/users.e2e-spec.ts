import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { compare } from 'bcryptjs';
import { User } from '../src/users/entities/user.entity.js';
import { UsersModule } from '../src/users/users.module.js';

describe('User registration (e2e)', () => {
  let app: INestApplication<App>;
  const registeredEmails = new Set<string>();
  const userId = '665f1a2b3c4d5e6f7890abcd';
  const storedUser = {
    _id: { toString: () => userId },
    name: 'Arpit Dahal',
    email: 'arpit@example.com',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const userModel = {
    exists: vi.fn(async ({ email }: { email: string }) =>
      registeredEmails.has(email) ? { _id: 'existing-user' } : null,
    ),
    create: vi.fn(async (fields: Record<string, string>) => {
      registeredEmails.add(fields.email);
      return {
        ...fields,
        _id: { toString: () => 'new-user-id' },
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      };
    }),
    find: vi.fn(() => ({
      exec: vi.fn(async () => [storedUser]),
    })),
    findById: vi.fn(() => ({
      exec: vi.fn(async () => storedUser),
    })),
    findByIdAndUpdate: vi.fn((_id: string, update: Record<string, string>) => ({
      exec: vi.fn(async () => ({ ...storedUser, ...update })),
    })),
    findByIdAndDelete: vi.fn(() => ({
      exec: vi.fn(async () => storedUser),
    })),
  };

  beforeEach(async () => {
    registeredEmails.clear();
    userModel.exists.mockClear();
    userModel.create.mockClear();
    userModel.find.mockClear();
    userModel.findById.mockClear();
    userModel.findByIdAndUpdate.mockClear();
    userModel.findByIdAndDelete.mockClear();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [UsersModule],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates a user, hashes the password, and strips unwanted properties', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 'Arpit@123',
        role: 'admin',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      id: 'new-user-id',
      name: 'Arpit Dahal',
      email: 'arpit@example.com',
    });
    expect(response.body).not.toHaveProperty('password');
    expect(userModel.create).toHaveBeenCalledOnce();
    const savedUser = userModel.create.mock.calls[0][0];
    expect(savedUser).not.toHaveProperty('role');
    expect(savedUser.password).not.toBe('Arpit@123');
    await expect(compare('Arpit@123', savedUser.password)).resolves.toBe(true);
  });

  it('rejects an email that is already registered', async () => {
    const body = {
      name: 'Arpit Dahal',
      email: 'arpit@example.com',
      password: 'Arpit@123',
    };

    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send(body)
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send(body)
      .expect(409);

    expect(userModel.create).toHaveBeenCalledOnce();
  });

  it('creates users through the standard collection endpoint', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/users')
      .send({
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 'Arpit@123',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      id: 'new-user-id',
      name: 'Arpit Dahal',
      email: 'arpit@example.com',
    });
    expect(response.body).not.toHaveProperty('password');
  });

  it('lists, retrieves, updates, and deletes users', async () => {
    const listResponse = await request(app.getHttpServer())
      .get('/api/v1/users')
      .expect(200);
    expect(listResponse.body).toMatchObject([
      { id: userId, name: 'Arpit Dahal', email: 'arpit@example.com' },
    ]);

    const getResponse = await request(app.getHttpServer())
      .get(`/api/v1/users/${userId}`)
      .expect(200);
    expect(getResponse.body).toMatchObject({
      id: userId,
      name: 'Arpit Dahal',
      email: 'arpit@example.com',
    });

    const updateResponse = await request(app.getHttpServer())
      .patch(`/api/v1/users/${userId}`)
      .send({ name: 'Updated Name' })
      .expect(200);
    expect(updateResponse.body).toMatchObject({
      id: userId,
      name: 'Updated Name',
    });
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { name: 'Updated Name' },
      { new: true, runValidators: true },
    );

    const deleteResponse = await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}`)
      .expect(200);
    expect(deleteResponse.body).toEqual({ id: userId, deleted: true });
  });

  it('hashes a password when updating a user', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/users/${userId}`)
      .send({ password: 'NewPassword123' })
      .expect(200);

    expect(response.body).not.toHaveProperty('password');
    const update = userModel.findByIdAndUpdate.mock.calls[0][1];
    expect(update.password).not.toBe('NewPassword123');
    await expect(compare('NewPassword123', update.password)).resolves.toBe(true);
  });

  it('rejects invalid and missing user IDs', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/not-an-id').expect(400);

    userModel.findById.mockImplementationOnce(() => ({
      exec: vi.fn(async () => null),
    }));
    await request(app.getHttpServer())
      .get(`/api/v1/users/${userId}`)
      .expect(404);
  });

  it('rejects an empty update', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${userId}`)
      .send({})
      .expect(400);
  });

  it('rejects invalid email addresses', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 'Arpit Dahal',
        email: 'not-an-email',
        password: 'Arpit@123',
      })
      .expect(400);
  });

  it('rejects an empty or whitespace-only name', async () => {
    for (const name of ['', '   ']) {
      await request(app.getHttpServer())
        .post('/api/v1/users/register')
        .send({
          name,
          email: 'arpit@example.com',
          password: 'Arpit@123',
        })
        .expect(400);
    }
  });

  it('rejects values that are not strings', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 123,
        email: 'arpit@example.com',
        password: 'Arpit@123',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 12345678,
      })
      .expect(400);
  });

  it('rejects values that exceed the field length limits', async () => {
    for (const body of [
      {
        name: 'n'.repeat(101),
        email: 'arpit@example.com',
        password: 'Arpit@123',
      },
      {
        name: 'Arpit Dahal',
        email: `${'a'.repeat(243)}@example.com`,
        password: 'Arpit@123',
      },
      {
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 'p'.repeat(129),
      },
    ]) {
      await request(app.getHttpServer())
        .post('/api/v1/users/register')
        .send(body)
        .expect(400);
    }
  });

  it('rejects passwords shorter than eight characters', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 'short7',
      })
      .expect(400);
  });

  it('rejects requests with missing required fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({})
      .expect(400);
  });

  it('returns a conflict when MongoDB reports a duplicate-key race', async () => {
    userModel.create.mockRejectedValueOnce({ code: 11000 });

    await request(app.getHttpServer())
      .post('/api/v1/users/register')
      .send({
        name: 'Arpit Dahal',
        email: 'arpit@example.com',
        password: 'Arpit@123',
      })
      .expect(409);
  });
});
