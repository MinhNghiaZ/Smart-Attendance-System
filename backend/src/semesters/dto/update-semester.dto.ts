import { PartialType } from '@nestjs/swagger';
import { CreateSemesterDto } from './create-semester.dto';

/**
 * UpdateSemesterDto — all fields optional via PartialType (PATCH semantics).
 */
export class UpdateSemesterDto extends PartialType(CreateSemesterDto) {}
