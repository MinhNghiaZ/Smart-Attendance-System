import { Module } from '@nestjs/common';
import { ClassSectionsController } from './class-sections.controller';
import { ClassSectionsService } from './class-sections.service';
import { SectionSchedulesService } from '../section-schedules/section-schedules.service';

/**
 * ClassSectionsModule — Admin/Lecturer/Student Class Section Management (CRUD).
 *
 * SectionSchedulesService is imported here to support the nested
 * GET /class-sections/:sectionId/schedules endpoint in ClassSectionsController.
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  controllers: [ClassSectionsController],
  providers: [ClassSectionsService, SectionSchedulesService],
  exports: [ClassSectionsService],
})
export class ClassSectionsModule {}
