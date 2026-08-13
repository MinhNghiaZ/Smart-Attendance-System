import { Module } from '@nestjs/common';
import { SectionSchedulesController } from './section-schedules.controller';
import { SectionSchedulesService } from './section-schedules.service';

/**
 * SectionSchedulesModule — Admin/Lecturer Section Schedule Management (CRUD).
 *
 * GET /class-sections/:sectionId/schedules is served by ClassSectionsModule
 * (which also imports SectionSchedulesService). This module handles the flat
 * /section-schedules resource for POST, PATCH, and DELETE.
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  controllers: [SectionSchedulesController],
  providers: [SectionSchedulesService],
  exports: [SectionSchedulesService],
})
export class SectionSchedulesModule {}
