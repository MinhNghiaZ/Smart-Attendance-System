import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET / (@Public): returns 200 with API health message', async () => {
    const res = await supertest(app.getHttpServer()).get('/').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      message: expect.any(String),
      timestamp: expect.any(String),
    });
  });
});
