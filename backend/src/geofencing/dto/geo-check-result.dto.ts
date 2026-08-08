/**
 * geo-check-result.dto.ts
 *
 * Value object returned by GeofencingService.isStudentInRoomRange().
 * Immutable — all fields are readonly.
 */
export class GeoCheckResultDto {
  /** True when the student's GPS position is within the room's allowed radius. */
  readonly isWithinRange: boolean;

  /** Straight-line distance in metres from the student to the room centroid. */
  readonly distanceMetres: number;

  /** The room's configured allowed radius in metres. */
  readonly allowedRadiusMetres: number;

  /**
   * Human-readable reason when isWithinRange = false.
   * Undefined when isWithinRange = true.
   */
  readonly failureReason?: 'OUT_OF_RANGE' | 'ROOM_NOT_FOUND' | 'INVALID_COORDS';

  constructor(init: GeoCheckResultDto) {
    this.isWithinRange = init.isWithinRange;
    this.distanceMetres = init.distanceMetres;
    this.allowedRadiusMetres = init.allowedRadiusMetres;
    this.failureReason = init.failureReason;
  }
}
