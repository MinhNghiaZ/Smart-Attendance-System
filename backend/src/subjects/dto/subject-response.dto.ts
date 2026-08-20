/**
 * Response shapes for /subjects endpoints.
 */

export class SubjectResponseDto {
  readonly subjectId: string;
  readonly code: string;
  readonly name: string;
  readonly credit: number;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly sectionsCount?: number;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;

  constructor(data: SubjectResponseDto) {
    Object.assign(this, data);
  }
}

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedSubjectResponseDto {
  readonly data: SubjectResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: SubjectResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

export class DeleteSubjectResponseDto {
  readonly message: string;
  readonly deletedSubjectId: string;
}
