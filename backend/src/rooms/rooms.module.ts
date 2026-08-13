import { Module } from '@nestjs/common';
import { GeofencingModule } from '../geofencing/geofencing.module';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

/**
 * RoomsModule — Admin Room Management (CRUD + PostGIS spatial queries).
 *
 * Imports GeofencingModule to inject GeofencingService for cache invalidation
 * on room update/delete.
 *
 * PrismaService is @Global() — no explicit import needed.
 */
@Module({
  imports: [GeofencingModule],
  controllers: [RoomsController],
  providers: [RoomsService],
})
export class RoomsModule {}
