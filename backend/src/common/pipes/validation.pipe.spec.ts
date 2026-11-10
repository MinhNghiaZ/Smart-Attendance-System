import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { CustomValidationPipe } from './validation.pipe';

class SampleDto {
  @IsString()
  @IsNotEmpty({ message: 'Username không được để trống' })
  username!: string;

  @IsInt()
  @Min(1)
  @Max(100)
  age!: number;
}

describe('CustomValidationPipe', () => {
  let pipe: CustomValidationPipe;
  const meta: ArgumentMetadata = {
    type: 'body',
    metatype: SampleDto,
    data: '',
  };

  beforeEach(() => {
    pipe = new CustomValidationPipe();
  });

  it('should validate and transform a valid DTO', async () => {
    const result = await pipe.transform(
      { username: 'student01', age: 20 },
      meta,
    );
    expect(result).toBeInstanceOf(SampleDto);
    expect(result).toEqual({ username: 'student01', age: 20 });
  });

  it('should throw BadRequestException with VALIDATION_ERROR code and fieldErrors on invalid fields', async () => {
    expect.assertions(3);
    try {
      await pipe.transform({ username: '', age: 200 }, meta);
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const response = (err as BadRequestException).getResponse() as any;
      expect(response.code).toBe('VALIDATION_ERROR');
      expect(response.details.fieldErrors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'username',
            message: 'Username không được để trống',
          }),
          expect.objectContaining({
            field: 'age',
          }),
        ]),
      );
    }
  });

  it('should reject non-whitelisted properties (forbidNonWhitelisted)', async () => {
    await expect(
      pipe.transform(
        { username: 'student01', age: 20, role: 'admin_hack' },
        meta,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
