import { PartialType } from '@nestjs/swagger';
import { CreateRoomDto } from './create-room.dto';

/**
 * UpdateRoomDto — all fields optional via PartialType (PATCH semantics).
 */
export class UpdateRoomDto extends PartialType(CreateRoomDto) {}
