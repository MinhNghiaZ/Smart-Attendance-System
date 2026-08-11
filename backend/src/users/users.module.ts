import { Module } from '@nestjs/common';
import { StudentAccountsController } from './controllers/student-accounts.controller';
import { UsersController } from './controllers/users.controller';
import { PasswordService } from './services/password.service';
import { StudentAccountsService } from './services/student-accounts.service';
import { UsersService } from './services/users.service';

/**
 * UsersModule — User & Account Management (Task 8).
 *
 * Provides:
 *  - Admin CRUD for all user accounts (/users)
 *  - Lecturer student-account management (/students)
 *
 * PrismaService and RedisService are @Global() and injected automatically.
 * No explicit imports required.
 */
@Module({
  controllers: [UsersController, StudentAccountsController],
  providers: [UsersService, StudentAccountsService, PasswordService],
  exports: [PasswordService],
})
export class UsersModule {}
