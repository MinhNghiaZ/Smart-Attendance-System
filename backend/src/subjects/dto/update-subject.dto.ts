import { PartialType } from '@nestjs/swagger';
import { CreateSubjectDto } from './create-subject.dto';

/**
 * UpdateSubjectDto — all fields optional via PartialType (PATCH semantics).
 */
export class UpdateSubjectDto extends PartialType(CreateSubjectDto) {}
