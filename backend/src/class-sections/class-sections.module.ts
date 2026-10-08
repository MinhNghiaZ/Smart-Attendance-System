import { Module } from '@nestjs/common';
import { ClassSectionsController } from './class-sections.controller';
import { ClassSectionsService } from './class-sections.service';
import { SectionSchedulesService } from '../section-schedules/section-schedules.service';
import { ExcelStudentParserService } from './services/excel-student-parser.service';
import { UsersModule } from '../users/users.module';

/**
 * ClassSectionsModule — Admin/Lecturer/Student Class Section Management (CRUD).
 *
 * SectionSchedulesService is imported here to support the nested
 * GET /class-sections/:sectionId/schedules endpoint in ClassSectionsController.
 *
 * UsersModule provides PasswordService for hashing default passwords on student import.
 * ExcelStudentParserService parses Excel/CSV files and generates sample templates.
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  imports: [UsersModule],
  controllers: [ClassSectionsController],
  providers: [
    ClassSectionsService,
    SectionSchedulesService,
    ExcelStudentParserService,
  ],
  exports: [ClassSectionsService, ExcelStudentParserService],
})
export class ClassSectionsModule {}
