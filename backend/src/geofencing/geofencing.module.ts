import { Module } from '@nestjs/common';
import { GeofencingService } from './geofencing.service';

/**
 * GeofencingModule — provides GeofencingService for PostGIS ST_DWithin
 * GPS boundary checks (Layer 2 of the three-layer check-in validation).
 *
 * PrismaService is provided by the global DatabaseModule.
 * RedisService is provided by the global RedisModule.
 * Neither needs to be imported explicitly here.
 *
 * Export GeofencingService so AttendanceModule and future feature modules
 * can inject it without declaring this module in their own imports array.
 */
@Module({
  providers: [GeofencingService],
  exports: [GeofencingService],
})
export class GeofencingModule {}
