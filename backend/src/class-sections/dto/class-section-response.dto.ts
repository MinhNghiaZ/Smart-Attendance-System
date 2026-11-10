/**
 * Response shapes for /class-sections and /section-schedules endpoints.
 */

// ── Nested summary DTOs ────────────────────────────────────────────────────────

export class SubjectSummaryDto {
  readonly subjectId: string;
  readonly code: string;
  readonly name: string;
  readonly credit: number;
}

export class SemesterSummaryDto {
  readonly semesterId: string;
  readonly semesterName: string;
  readonly code: string | null;
  readonly isActive: boolean;
}

export class LecturerSummaryDto {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
}

export class SectionScheduleSummaryDto {
  readonly scheduleId: string;
  readonly roomId: string;
  readonly roomCode: string;
  readonly dayOfWeek: string;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly startDate: Date;
  readonly endDate: Date;
}

// ── Class Section response DTOs ────────────────────────────────────────────────

/**
 * ClassSectionResponseDto — returned by list and basic detail endpoints.
 */
export class ClassSectionResponseDto {
  readonly sectionId: string;
  readonly subject: SubjectSummaryDto;
  readonly semester: SemesterSummaryDto;
  readonly lecturer: LecturerSummaryDto;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly totalSessions?: number;
  readonly completedSessions?: number;
  readonly enrollmentCount?: number;
  readonly roomCode?: string | null;
  readonly earlyBufferMinutes?: number | null;
  readonly gracePeriodMinutes?: number | null;
  readonly maxLateMinutes?: number | null;

  constructor(data: ClassSectionResponseDto) {
    Object.assign(this, data);
  }
}

/**
 * ClassSectionDetailResponseDto — returned by GET /class-sections/:id.
 * Includes the full schedule list and enrollment count.
 */
export class ClassSectionDetailResponseDto extends ClassSectionResponseDto {
  readonly schedules: SectionScheduleSummaryDto[];
  readonly enrollmentCount: number;

  constructor(data: ClassSectionDetailResponseDto) {
    super(data);
    this.schedules = data.schedules;
    this.enrollmentCount = data.enrollmentCount;
  }
}

// ── Pagination wrappers ────────────────────────────────────────────────────────

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedClassSectionResponseDto {
  readonly data: ClassSectionResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: ClassSectionResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

// ── Delete response ────────────────────────────────────────────────────────────

export class DeleteClassSectionResponseDto {
  readonly message: string;
  readonly deletedSectionId: string;
}
