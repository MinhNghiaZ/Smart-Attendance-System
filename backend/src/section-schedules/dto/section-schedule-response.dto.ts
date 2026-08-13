/**
 * Response shapes for /section-schedules endpoints.
 */

export class SectionScheduleResponseDto {
  readonly scheduleId: string;
  readonly sectionId: string;
  readonly roomId: string;
  readonly roomCode: string;
  readonly dayOfWeek: string;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly startDate: Date;
  readonly endDate: Date;

  constructor(data: SectionScheduleResponseDto) {
    Object.assign(this, data);
  }
}

export class DeleteSectionScheduleResponseDto {
  readonly message: string;
  readonly deletedScheduleId: string;
}
