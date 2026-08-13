/**
 * Response shapes for /semesters endpoints.
 *
 * `status` is a computed field derived from dates and isActive:
 *  - "active"   — isActive = true
 *  - "upcoming" — isActive = false AND now < semesterStartDate
 *  - "closed"   — isActive = false AND now > semesterEndDate
 *  - "inactive" — isActive = false AND within date range
 */

export type SemesterStatus = 'active' | 'upcoming' | 'closed' | 'inactive';

export class SemesterResponseDto {
  readonly semesterId: string;
  readonly code: string | null;
  readonly semesterName: string;
  readonly semesterStartDate: Date;
  readonly semesterEndDate: Date;
  readonly isActive: boolean;
  /** Computed lifecycle status derived from isActive + date comparison. */
  readonly status: SemesterStatus;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;

  constructor(data: SemesterResponseDto) {
    Object.assign(this, data);
  }
}

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedSemesterResponseDto {
  readonly data: SemesterResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: SemesterResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

export class DeleteSemesterResponseDto {
  readonly message: string;
  readonly deletedSemesterId: string;
}
