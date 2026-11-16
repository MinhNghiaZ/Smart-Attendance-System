import { HttpService } from '@nestjs/axios';
import { InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { AiServiceClient } from './ai-client.service';
import {
  AiServiceUnavailableException,
  LivenessFailedException,
  MultipleFacesDetectedException,
  MaskDetectedException,
  SunglassesDetectedException,
  FaceNotFrontalException,
  NoFaceDetectedException,
} from './exceptions/ai-client.exceptions';

/** Build a minimal AxiosResponse mock. */
function mockResponse<T>(data: T, status = 200): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: 'OK',
    headers: {},
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse<T>;
}

/** Build a minimal AxiosError mock with a JSON response body. */
function mockAxiosError(
  status: number,
  detail: Record<string, unknown>,
): AxiosError {
  const error = new AxiosError('Request failed');
  error.response = {
    data: { detail },
    status,
    statusText: String(status),
    headers: {},
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse;
  return error;
}

const MOCK_EMBEDDING = Array.from({ length: 512 }, (_, i) => i / 512);

const SUCCESSFUL_PAYLOAD = {
  is_real: true,
  real_score: 0.97,
  fake_score: 0.03,
  mask_score: 0.02,
  embedding: MOCK_EMBEDDING,
  bbox: { x1: 10, y1: 20, x2: 110, y2: 120 },
};

describe('AiServiceClient', () => {
  let service: AiServiceClient;
  let httpService: jest.Mocked<Pick<HttpService, 'post'>>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiServiceClient,
        {
          provide: HttpService,
          useValue: { post: jest.fn() },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback: unknown) => {
              if (key === 'aiService.baseUrl') return 'http://ai-service:8000';
              if (key === 'aiService.timeoutMs') return 5000;
              if (key === 'aiService.apiKey')
                return 'test-only-ai-service-key-'.padEnd(48, 'x');
              return fallback;
            }),
          },
        },
      ],
    }).compile();

    service = module.get(AiServiceClient);
    httpService = module.get(HttpService);
  });

  const fakeRequest = {
    imageBuffer: Buffer.from('fake-image'),
    filename: 'test.jpg',
  };

  it('fails closed when the internal service key is not configured', () => {
    const config = { get: (_key: string, fallback: unknown) => fallback };
    expect(
      () =>
        new AiServiceClient(
          httpService as unknown as HttpService,
          config as ConfigService,
        ),
    ).toThrow('AI_SERVICE_API_KEY');
  });

  // ── Happy path ─────────────────────────────────────────────────────────────

  it('returns camelCase VerifyFaceResponse on HTTP 200', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      of(mockResponse(SUCCESSFUL_PAYLOAD)),
    );

    const result = await service.verifyFace(fakeRequest);

    expect(result.isReal).toBe(true);
    expect(httpService.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-AI-Service-Key': 'test-only-ai-service-key-'.padEnd(48, 'x'),
        }),
      }),
    );
    expect(result.realScore).toBe(0.97);
    expect(result.fakeScore).toBe(0.03);
    expect(result.maskScore).toBe(0.02);
    expect(result.embedding).toHaveLength(512);
    expect(result.bbox).toEqual({ x1: 10, y1: 20, x2: 110, y2: 120 });
  });

  it('throws InternalServerErrorException when mask_score is missing from response', async () => {
    const payloadWithoutMask = { ...SUCCESSFUL_PAYLOAD };
    delete (payloadWithoutMask as any).mask_score;

    (httpService.post as jest.Mock).mockReturnValue(
      of(mockResponse(payloadWithoutMask)),
    );

    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  // ── 4xx non-retryable errors ────────────────────────────────────────────────

  it('preserves FACE_NOT_FRONTAL as a non-retryable validation error', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() => mockAxiosError(400, { error_code: 'FACE_NOT_FRONTAL' })),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(FaceNotFrontalException);
  });

  it('throws NoFaceDetectedException on HTTP 400 / NO_FACE_DETECTED', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() => mockAxiosError(400, { error_code: 'NO_FACE_DETECTED' })),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      NoFaceDetectedException,
    );
  });

  it('throws MaskDetectedException on HTTP 400 / MASK_DETECTED', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(400, { error_code: 'MASK_DETECTED', mask_score: 0.95 }),
      ),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      MaskDetectedException,
    );
  });

  it('throws SunglassesDetectedException on HTTP 400 / SUNGLASSES_DETECTED', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(400, {
          error_code: 'SUNGLASSES_DETECTED',
          sunglasses_score: 0.98,
        }),
      ),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      SunglassesDetectedException,
    );
  });

  it('throws FaceNotFrontalException on HTTP 400 / FACE_NOT_FRONTAL', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(400, { error_code: 'FACE_NOT_FRONTAL' }),
      ),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      FaceNotFrontalException,
    );
  });

  it('throws MultipleFacesDetectedException on HTTP 400 / MULTIPLE_FACES_DETECTED', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(400, { error_code: 'MULTIPLE_FACES_DETECTED' }),
      ),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      MultipleFacesDetectedException,
    );
  });

  it('throws LivenessFailedException on HTTP 403 / SPOOF_DETECTED', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(403, {
          error_code: 'SPOOF_DETECTED',
          real_score: 0.12,
          fake_score: 0.88,
        }),
      ),
    );
    const err = await service.verifyFace(fakeRequest).catch((e) => e);
    expect(err).toBeInstanceOf(LivenessFailedException);
    expect((err as LivenessFailedException).realScore).toBe(0.12);
  });

  // ── 5xx retryable errors ────────────────────────────────────────────────────

  it('throws AiServiceUnavailableException on HTTP 500', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() =>
        mockAxiosError(500, { message: 'Internal server error' }),
      ),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      AiServiceUnavailableException,
    );
  });

  it('throws AiServiceUnavailableException on network timeout (no response)', async () => {
    const timeoutError = new AxiosError('timeout of 5000ms exceeded');
    // Simulate ECONNABORTED — no response property
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() => timeoutError),
    );
    await expect(service.verifyFace(fakeRequest)).rejects.toThrow(
      AiServiceUnavailableException,
    );
  });

  // ── Single-attempt verification ─────────────────────────────────────────────

  it('calls the AI service exactly once per verifyFace() invocation', async () => {
    (httpService.post as jest.Mock).mockReturnValue(
      of(mockResponse(SUCCESSFUL_PAYLOAD)),
    );
    await service.verifyFace(fakeRequest);
    expect(httpService.post).toHaveBeenCalledTimes(1);
  });
});
