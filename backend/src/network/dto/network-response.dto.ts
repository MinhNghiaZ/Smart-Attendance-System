/**
 * Response shapes for /networks endpoints.
 */

export class NetworkResponseDto {
  readonly networkId: string;
  readonly networkName: string;
  readonly ipAddress: string;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;

  constructor(data: NetworkResponseDto) {
    Object.assign(this, data);
  }
}

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedNetworkResponseDto {
  readonly data: NetworkResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: NetworkResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

export class DeleteNetworkResponseDto {
  readonly message: string;
  readonly deletedNetworkId: string;
}
