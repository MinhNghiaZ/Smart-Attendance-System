import { Module } from '@nestjs/common';
import { SubjectsController } from './subjects.controller';
import { SubjectsService } from './subjects.service';

/**
 * SubjectsModule — Admin Subject Management (CRUD).
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  controllers: [SubjectsController],
  providers: [SubjectsService],
})
export class SubjectsModule {}
