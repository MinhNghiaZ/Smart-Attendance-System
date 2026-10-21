import { RoomsController } from './rooms.controller';
import { NetworkController } from '../network/network.controller';
import { SemestersController } from '../semesters/semesters.controller';
import { SubjectsController } from '../subjects/subjects.controller';

describe('Admin Academic & Infrastructure Controllers', () => {
  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';
  const TARGET_ID = '01950000-0000-7000-8000-000000000111';
  const req = { user: { sub: ADMIN_ID, role: 'admin' } } as any;

  describe('RoomsController', () => {
    let controller: RoomsController;
    let mockService: any;

    beforeEach(() => {
      mockService = {
        createRoom: jest.fn().mockResolvedValue({ roomId: TARGET_ID }),
        listActiveRoomsForLecturer: jest.fn().mockResolvedValue([]),
        listRooms: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getRoomById: jest.fn().mockResolvedValue({ roomId: TARGET_ID }),
        updateRoom: jest.fn().mockResolvedValue({ roomId: TARGET_ID }),
        deleteRoom: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new RoomsController(mockService);
    });

    it('should delegate all CRUD and options endpoints to RoomsService', async () => {
      const dto = {
        room: 'B3-101',
        building: 'B3',
        latitude: 11.05,
        longitude: 106.66,
        radiusMeters: 50,
      };
      await controller.createRoom(dto as any, req);
      expect(mockService.createRoom).toHaveBeenCalledWith(dto, ADMIN_ID);

      await controller.listRoomOptions();
      expect(mockService.listActiveRoomsForLecturer).toHaveBeenCalled();

      await controller.listRooms({ page: 1 } as any);
      expect(mockService.listRooms).toHaveBeenCalledWith({ page: 1 });

      await controller.getRoomById(TARGET_ID);
      expect(mockService.getRoomById).toHaveBeenCalledWith(TARGET_ID);

      await controller.updateRoom(TARGET_ID, { radiusMeters: 60 } as any, req);
      expect(mockService.updateRoom).toHaveBeenCalledWith(
        TARGET_ID,
        { radiusMeters: 60 },
        ADMIN_ID,
      );

      await controller.deleteRoom(TARGET_ID, req);
      expect(mockService.deleteRoom).toHaveBeenCalledWith(TARGET_ID, ADMIN_ID);
    });
  });

  describe('NetworkController', () => {
    let controller: NetworkController;
    let mockService: any;

    beforeEach(() => {
      mockService = {
        createNetwork: jest.fn().mockResolvedValue({ networkId: TARGET_ID }),
        listNetworks: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getNetworkById: jest.fn().mockResolvedValue({ networkId: TARGET_ID }),
        updateNetwork: jest.fn().mockResolvedValue({ networkId: TARGET_ID }),
        deleteNetwork: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new NetworkController(mockService);
    });

    it('should delegate all CRUD endpoints to NetworkService', async () => {
      const dto = { name: 'EIU Campus', ipAddress: '172.16.0.0/16' };
      await controller.createNetwork(dto as any, req);
      expect(mockService.createNetwork).toHaveBeenCalledWith(dto, ADMIN_ID);

      await controller.listNetworks({ page: 1 } as any);
      expect(mockService.listNetworks).toHaveBeenCalledWith({ page: 1 });

      await controller.getNetworkById(TARGET_ID);
      expect(mockService.getNetworkById).toHaveBeenCalledWith(TARGET_ID);

      await controller.updateNetwork(TARGET_ID, { isActive: false } as any, req);
      expect(mockService.updateNetwork).toHaveBeenCalledWith(
        TARGET_ID,
        { isActive: false },
        ADMIN_ID,
      );

      await controller.deleteNetwork(TARGET_ID, req);
      expect(mockService.deleteNetwork).toHaveBeenCalledWith(
        TARGET_ID,
        ADMIN_ID,
      );
    });
  });

  describe('SemestersController', () => {
    let controller: SemestersController;
    let mockService: any;

    beforeEach(() => {
      mockService = {
        createSemester: jest.fn().mockResolvedValue({ semesterId: TARGET_ID }),
        listSemesters: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getSemesterById: jest.fn().mockResolvedValue({ semesterId: TARGET_ID }),
        updateSemester: jest.fn().mockResolvedValue({ semesterId: TARGET_ID }),
        updateSemesterStatus: jest
          .fn()
          .mockResolvedValue({ semesterId: TARGET_ID, isActive: true }),
        deleteSemester: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new SemestersController(mockService);
    });

    it('should delegate all CRUD and status endpoints to SemestersService', async () => {
      const dto = {
        semesterName: 'Fall 2026',
        semesterStartDate: '2026-09-01',
        semesterEndDate: '2026-12-31',
      };
      await controller.createSemester(dto as any, req);
      expect(mockService.createSemester).toHaveBeenCalledWith(dto, ADMIN_ID);

      await controller.listSemesters({ page: 1 } as any);
      expect(mockService.listSemesters).toHaveBeenCalledWith({ page: 1 });

      await controller.getSemesterById(TARGET_ID);
      expect(mockService.getSemesterById).toHaveBeenCalledWith(TARGET_ID);

      await controller.updateSemester(
        TARGET_ID,
        { semesterName: 'Fall 26' } as any,
        req,
      );
      expect(mockService.updateSemester).toHaveBeenCalledWith(
        TARGET_ID,
        { semesterName: 'Fall 26' },
        ADMIN_ID,
      );

      await controller.updateSemesterStatus(
        TARGET_ID,
        { isActive: true } as any,
        req,
      );
      expect(mockService.updateSemesterStatus).toHaveBeenCalledWith(
        TARGET_ID,
        { isActive: true },
        ADMIN_ID,
      );

      await controller.deleteSemester(TARGET_ID, req);
      expect(mockService.deleteSemester).toHaveBeenCalledWith(
        TARGET_ID,
        ADMIN_ID,
      );
    });
  });

  describe('SubjectsController', () => {
    let controller: SubjectsController;
    let mockService: any;

    beforeEach(() => {
      mockService = {
        createSubject: jest.fn().mockResolvedValue({ subjectId: TARGET_ID }),
        listSubjects: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getSubjectById: jest.fn().mockResolvedValue({ subjectId: TARGET_ID }),
        updateSubject: jest.fn().mockResolvedValue({ subjectId: TARGET_ID }),
        deleteSubject: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new SubjectsController(mockService);
    });

    it('should delegate all CRUD endpoints to SubjectsService', async () => {
      const dto = { code: 'CS101', name: 'Intro to CS', credit: 4 };
      await controller.createSubject(dto as any, req);
      expect(mockService.createSubject).toHaveBeenCalledWith(dto, ADMIN_ID);

      await controller.listSubjects({ page: 1 } as any);
      expect(mockService.listSubjects).toHaveBeenCalledWith({ page: 1 });

      await controller.getSubjectById(TARGET_ID);
      expect(mockService.getSubjectById).toHaveBeenCalledWith(TARGET_ID);

      await controller.updateSubject(TARGET_ID, { credit: 3 } as any, req);
      expect(mockService.updateSubject).toHaveBeenCalledWith(
        TARGET_ID,
        { credit: 3 },
        ADMIN_ID,
      );

      await controller.deleteSubject(TARGET_ID, req);
      expect(mockService.deleteSubject).toHaveBeenCalledWith(
        TARGET_ID,
        ADMIN_ID,
      );
    });
  });
});
