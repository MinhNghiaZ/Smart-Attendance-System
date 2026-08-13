import { PartialType } from '@nestjs/swagger';
import { CreateNetworkDto } from './create-network.dto';

/**
 * UpdateNetworkDto — all fields optional via PartialType (PATCH semantics).
 */
export class UpdateNetworkDto extends PartialType(CreateNetworkDto) {}
