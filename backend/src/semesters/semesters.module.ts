import { Module } from '@nestjs/common';
import { SemestersController } from './semesters.controller';
import { SemestersService } from './semesters.service';

/**
 * SemestersModule — Admin Semester Management (CRUD + single-active transaction).
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  controllers: [SemestersController],
  providers: [SemestersService],
})
export class SemestersModule {}
