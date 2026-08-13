import { Module } from '@nestjs/common';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

/**
 * NetworkModule — allowed network CIDR management.
 *
 * Provides:
 *  - NetworkService.isIpAllowed() for attendance check-in validation (Layer 1)
 *  - Admin CRUD endpoints via NetworkController (/networks)
 *
 * PrismaService and RedisService are @Global() — no explicit imports needed.
 */
@Module({
  controllers: [NetworkController],
  providers: [NetworkService],
  exports: [NetworkService],
})
export class NetworkModule {}
