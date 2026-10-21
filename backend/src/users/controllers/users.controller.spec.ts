import { UsersController } from './users.controller';
import { StudentAccountsController } from './student-accounts.controller';

describe('UsersController & StudentAccountsController', () => {
  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';

  describe('UsersController', () => {
    let controller: UsersController;
    let mockUsersService: any;

    beforeEach(() => {
      mockUsersService = {
        createUser: jest.fn().mockResolvedValue({ userId: STUDENT_ID }),
        listUsers: jest.fn().mockResolvedValue({ data: [], meta: {} }),
        getUserById: jest.fn().mockResolvedValue({ userId: STUDENT_ID }),
        updateUser: jest.fn().mockResolvedValue({ userId: STUDENT_ID }),
        updateUserStatus: jest
          .fn()
          .mockResolvedValue({ userId: STUDENT_ID, isActive: false }),
        adminResetPassword: jest
          .fn()
          .mockResolvedValue({ temporaryPassword: 'Tmp@Password1' }),
        deleteUser: jest.fn().mockResolvedValue({ deleted: true }),
      };
      controller = new UsersController(mockUsersService);
    });

    it('should delegate all user management endpoints to UsersService', async () => {
      const req = { user: { sub: ADMIN_ID, role: 'admin' } } as any;

      await controller.createUser({ username: 'sv1' } as any, req);
      expect(mockUsersService.createUser).toHaveBeenCalledWith(
        { username: 'sv1' },
        ADMIN_ID,
      );

      await controller.listUsers({ page: 1 } as any);
      expect(mockUsersService.listUsers).toHaveBeenCalledWith({ page: 1 });

      await controller.getUserById(STUDENT_ID);
      expect(mockUsersService.getUserById).toHaveBeenCalledWith(STUDENT_ID);

      await controller.updateUser(
        STUDENT_ID,
        { fullName: 'Updated' } as any,
        req,
      );
      expect(mockUsersService.updateUser).toHaveBeenCalledWith(
        STUDENT_ID,
        { fullName: 'Updated' },
        ADMIN_ID,
      );

      await controller.updateUserStatus(
        STUDENT_ID,
        { isActive: false } as any,
        req,
      );
      expect(mockUsersService.updateUserStatus).toHaveBeenCalledWith(
        STUDENT_ID,
        { isActive: false },
        ADMIN_ID,
      );

      await controller.resetPassword(STUDENT_ID, {} as any, req);
      expect(mockUsersService.adminResetPassword).toHaveBeenCalledWith(
        STUDENT_ID,
        {},
        ADMIN_ID,
      );

      await controller.deleteUser(STUDENT_ID, req);
      expect(mockUsersService.deleteUser).toHaveBeenCalledWith(
        STUDENT_ID,
        ADMIN_ID,
      );
    });
  });

  describe('StudentAccountsController', () => {
    let controller: StudentAccountsController;
    let mockStudentAccountsService: any;

    beforeEach(() => {
      mockStudentAccountsService = {
        createStudentAccount: jest
          .fn()
          .mockResolvedValue({ userId: STUDENT_ID }),
        resetStudentPassword: jest
          .fn()
          .mockResolvedValue({ temporaryPassword: 'Tmp@Password2' }),
      };
      controller = new StudentAccountsController(mockStudentAccountsService);
    });

    it('should delegate lecturer student account endpoints to StudentAccountsService', async () => {
      const req = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;
      const dto = {
        username: 'SV100',
        fullName: 'Nguyen Van B',
        email: 'sv100@eiu.edu.vn',
        sectionId: 'sec-1',
      };

      await controller.createStudentAccount(dto as any, req);
      expect(
        mockStudentAccountsService.createStudentAccount,
      ).toHaveBeenCalledWith(dto, LECTURER_ID);

      await controller.resetStudentPassword(STUDENT_ID, req);
      expect(
        mockStudentAccountsService.resetStudentPassword,
      ).toHaveBeenCalledWith(STUDENT_ID, LECTURER_ID);
    });
  });
});
