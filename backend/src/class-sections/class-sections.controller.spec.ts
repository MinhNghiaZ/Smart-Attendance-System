import { BadRequestException, StreamableFile } from '@nestjs/common';
import { ClassSectionsController } from './class-sections.controller';
import { SectionSchedulesController } from '../section-schedules/section-schedules.controller';

describe('ClassSectionsController & SectionSchedulesController', () => {
  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';
  const SECTION_ID = '01950000-0000-7000-8000-000000000101';
  const SCHEDULE_ID = '01950000-0000-7000-8000-000000000201';

  describe('ClassSectionsController', () => {
    let controller: ClassSectionsController;
    let mockClassSectionsService: any;
    let mockSchedulesService: any;

    beforeEach(() => {
      mockClassSectionsService = {
        createSection: jest.fn().mockResolvedValue({ sectionId: SECTION_ID }),
        listSections: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getImportTemplate: jest
          .fn()
          .mockResolvedValue(Buffer.from('excel-template')),
        getSectionById: jest.fn().mockResolvedValue({ sectionId: SECTION_ID }),
        updateSection: jest.fn().mockResolvedValue({ sectionId: SECTION_ID }),
        deleteSection: jest.fn().mockResolvedValue({ deleted: true }),
        getSectionSessions: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getSectionStudents: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        enrollStudents: jest.fn().mockResolvedValue({ enrolledCount: 2 }),
        unenrollStudent: jest.fn().mockResolvedValue({ removed: true }),
        importStudentsFromExcel: jest
          .fn()
          .mockResolvedValue({ dryRun: false, totalRows: 5 }),
      };

      mockSchedulesService = {
        getSchedulesBySection: jest.fn().mockResolvedValue([]),
      };

      controller = new ClassSectionsController(
        mockClassSectionsService,
        mockSchedulesService,
      );
    });

    it('should delegate all ClassSections endpoints and validate Excel upload file', async () => {
      const adminReq = { user: { sub: ADMIN_ID, role: 'admin' } } as any;
      const lecReq = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;

      await controller.createSection({} as any, adminReq);
      expect(mockClassSectionsService.createSection).toHaveBeenCalledWith(
        {},
        ADMIN_ID,
      );

      await controller.listSections({ page: 1 }, lecReq);
      expect(mockClassSectionsService.listSections).toHaveBeenCalledWith(
        { page: 1 },
        LECTURER_ID,
        'lecturer',
      );

      const mockRes = { set: jest.fn() } as any;
      const templateFile = await controller.downloadImportTemplate(mockRes);
      expect(templateFile).toBeInstanceOf(StreamableFile);
      expect(mockRes.set).toHaveBeenCalledWith(
        expect.objectContaining({
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );

      await controller.getSectionById(SECTION_ID, lecReq);
      expect(mockClassSectionsService.getSectionById).toHaveBeenCalledWith(
        SECTION_ID,
        LECTURER_ID,
        'lecturer',
      );

      await controller.updateSection(SECTION_ID, {}, adminReq);
      expect(mockClassSectionsService.updateSection).toHaveBeenCalledWith(
        SECTION_ID,
        {},
        ADMIN_ID,
        'admin',
      );

      await controller.deleteSection(SECTION_ID, adminReq);
      expect(mockClassSectionsService.deleteSection).toHaveBeenCalledWith(
        SECTION_ID,
        ADMIN_ID,
      );

      await controller.getSchedulesBySection(SECTION_ID, lecReq);
      expect(mockSchedulesService.getSchedulesBySection).toHaveBeenCalledWith(
        SECTION_ID,
        LECTURER_ID,
        'lecturer',
      );

      await controller.getSectionSessions(SECTION_ID, {}, lecReq);
      expect(mockClassSectionsService.getSectionSessions).toHaveBeenCalledWith(
        SECTION_ID,
        {},
        LECTURER_ID,
        'lecturer',
      );

      await controller.getSectionStudents(SECTION_ID, {}, lecReq);
      expect(mockClassSectionsService.getSectionStudents).toHaveBeenCalledWith(
        SECTION_ID,
        {},
        LECTURER_ID,
        'lecturer',
      );

      await controller.enrollStudents(
        SECTION_ID,
        { studentIds: [STUDENT_ID] },
        lecReq,
      );
      expect(mockClassSectionsService.enrollStudents).toHaveBeenCalledWith(
        SECTION_ID,
        { studentIds: [STUDENT_ID] },
        LECTURER_ID,
        'lecturer',
      );

      await controller.unenrollStudent(SECTION_ID, STUDENT_ID, lecReq);
      expect(mockClassSectionsService.unenrollStudent).toHaveBeenCalledWith(
        SECTION_ID,
        STUDENT_ID,
        LECTURER_ID,
        'lecturer',
      );

      // Missing file on importStudentsExcel -> 400
      await expect(
        controller.importStudentsExcel(
          SECTION_ID,
          undefined as any,
          true,
          lecReq,
        ),
      ).rejects.toThrow(BadRequestException);

      // Valid file on importStudentsExcel
      const file = {
        buffer: Buffer.from('csv-data'),
        originalname: 'students.csv',
      } as Express.Multer.File;
      await controller.importStudentsExcel(SECTION_ID, file, false, lecReq);
      expect(
        mockClassSectionsService.importStudentsFromExcel,
      ).toHaveBeenCalledWith(
        SECTION_ID,
        file.buffer,
        'students.csv',
        false,
        LECTURER_ID,
        'lecturer',
      );
    });
  });

  describe('SectionSchedulesController', () => {
    let controller: SectionSchedulesController;
    let mockService: any;

    beforeEach(() => {
      mockService = {
        createSchedule: jest
          .fn()
          .mockResolvedValue({ scheduleId: SCHEDULE_ID }),
        updateSchedule: jest
          .fn()
          .mockResolvedValue({ scheduleId: SCHEDULE_ID }),
        generateSessions: jest.fn().mockResolvedValue({ generatedCount: 15 }),
        deleteSchedule: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new SectionSchedulesController(mockService);
    });

    it('should delegate create, update, generate-sessions, and delete to SectionSchedulesService', async () => {
      const req = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;

      await controller.createSchedule({} as any, req);
      expect(mockService.createSchedule).toHaveBeenCalledWith(
        {},
        LECTURER_ID,
        'lecturer',
      );

      await controller.updateSchedule(SCHEDULE_ID, {}, req);
      expect(mockService.updateSchedule).toHaveBeenCalledWith(
        SCHEDULE_ID,
        {},
        LECTURER_ID,
        'lecturer',
      );

      await controller.generateSessions(SCHEDULE_ID, req);
      expect(mockService.generateSessions).toHaveBeenCalledWith(
        SCHEDULE_ID,
        LECTURER_ID,
        'lecturer',
      );

      await controller.deleteSchedule(SCHEDULE_ID, req);
      expect(mockService.deleteSchedule).toHaveBeenCalledWith(
        SCHEDULE_ID,
        LECTURER_ID,
        'lecturer',
      );
    });
  });
});
