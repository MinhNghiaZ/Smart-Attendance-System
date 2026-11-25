import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AcceptLanguageResolver, I18nModule } from 'nestjs-i18n';
import { join } from 'node:path';
import request from 'supertest';
import { HttpExceptionFilter } from '../filters/http-exception.filter';
import { LocalizedBadRequestException } from './api-message';

@Controller()
class ImportErrorController {
  @Get()
  fail() {
    throw new LocalizedBadRequestException('STUDENT_LIMIT', { limit: 500, count: 501 });
  }
}

describe('localized API errors over HTTP', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [I18nModule.forRoot({
        fallbackLanguage: 'vi',
        loaderOptions: { path: join(__dirname, '../../i18n') },
        resolvers: [AcceptLanguageResolver],
      })],
      controllers: [ImportErrorController],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it.each([
    ['en', 'The file exceeds the limit of 500 students per import (501 rows found). Split the file and try again.'],
    ['vi', 'File vượt quá giới hạn tối đa 500 sinh viên mỗi lần import (tìm thấy 501 dòng). Vui lòng chia nhỏ file.'],
  ])('returns the specific error in %s', async (locale, message) => {
    const res = await request(app.getHttpServer()).get('/').set('Accept-Language', locale).expect(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message });
  });
});
