import { ApiProperty } from '@nestjs/swagger';

export class BiometricRegisterDataDto {
  @ApiProperty({
    example: '018f3a5b-7c8d-7123-89ab-cdef01234567',
    description: 'UUID of the registered student',
  })
  readonly studentId!: string;

  @ApiProperty({
    example: '2026-08-11T13:15:00.000Z',
    description: 'ISO 8601 timestamp of registration',
  })
  readonly registeredAt!: string;

  @ApiProperty({
    example: 1,
    description: 'Version of the orthogonal transform matrix used',
  })
  readonly matrixVersion!: number;

  @ApiProperty({
    example: 0.9984,
    description: 'Anti-spoof liveness confidence score (0.0 to 1.0)',
  })
  readonly livenessScore!: number;
}

/** Response shape returned by POST /biometrics/register. */
export class BiometricRegisterResponseDto {
  @ApiProperty({ example: true })
  readonly success: boolean = true;

  @ApiProperty({
    example: 'Biometric face registration completed successfully',
  })
  readonly message: string;

  @ApiProperty({ type: BiometricRegisterDataDto })
  readonly data: BiometricRegisterDataDto;

  constructor(params: {
    studentId: string;
    registeredAt: Date;
    matrixVersion: number;
    livenessScore: number;
  }) {
    this.message = 'Biometric face registration completed successfully';
    this.data = {
      studentId: params.studentId,
      registeredAt: params.registeredAt.toISOString(),
      matrixVersion: params.matrixVersion,
      livenessScore: params.livenessScore,
    };
  }
}
