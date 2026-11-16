import { HttpService } from '@nestjs/axios';
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FormData = require('form-data') as typeof import('form-data');
import { firstValueFrom } from 'rxjs';
import type { VerifyFaceRequest } from './dto/verify-face-request.dto';
import type { VerifyFaceResponse } from './dto/verify-face-response.dto';
import {
  AiServiceUnavailableException,
  LivenessFailedException,
  MaskDetectedException,
  SunglassesDetectedException,
  FaceNotFrontalException,
  MultipleFacesDetectedException,
  NoFaceDetectedException,
} from './exceptions/ai-client.exceptions';

/**
 * Raw JSON shape returned by the FastAPI /api/faces/verify endpoint.
 * snake_case matches the FastAPI Pydantic model field names.
 */
interface FastApiVerifyPayload {
  is_real: boolean;
  real_score: number;
  fake_score: number;
  mask_score: number;
  sunglasses_score?: number;
  embedding: number[];
  bbox: { x1: number; y1: number; x2: number; y2: number };
}

/**
 * Raw error JSON returned by FastAPI for 4xx validation failures.
 */
interface FastApiErrorDetail {
  message?: string;
  error_code?: string;
  real_score?: number;
  fake_score?: number;
  mask_score?: number;
  sunglasses_score?: number;
}

/**
 * AiServiceClient — HTTP client wrapping the FastAPI face verification service.
 *
 * Design contracts:
 * - Single HTTP attempt per call (zero internal retries). Transient 5xx / timeout
 *   errors throw AiServiceUnavailableException, delegating retry control entirely
 *   to BullMQ's exponential backoff worker strategy.
 * - 4xx errors are non-retryable domain exceptions; they short-circuit immediately.
 * - All snake_case FastAPI fields are mapped to camelCase TypeScript on return.
 */
@Injectable()
export class AiServiceClient {
  private readonly logger = new Logger(AiServiceClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly apiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.apiKey = this.configService.get<string>('aiService.apiKey', '');
    if (this.apiKey.length < 32) {
      throw new Error('AI_SERVICE_API_KEY must contain at least 32 characters');
    }
    this.baseUrl = this.configService.get<string>(
      'aiService.baseUrl',
      'http://localhost:8000',
    );
    this.timeoutMs = this.configService.get<number>(
      'aiService.timeoutMs',
      5000,
    );
  }

  /**
   * Submit a cropped face image for liveness + ArcFace embedding extraction.
   *
   * Endpoint: POST /api/faces/verify
   *
   * @throws {NoFaceDetectedException}        HTTP 400, error_code=NO_FACE_DETECTED
   * @throws {MultipleFacesDetectedException}  HTTP 400, error_code=MULTIPLE_FACES_DETECTED
   * @throws {MaskDetectedException}           HTTP 400, error_code=MASK_DETECTED
   * @throws {LivenessFailedException}         HTTP 403, error_code=SPOOF_DETECTED
   * @throws {AiServiceUnavailableException}   HTTP 5xx or network failure — BullMQ retryable
   */
  async verifyFace(request: VerifyFaceRequest): Promise<VerifyFaceResponse> {
    const { imageBuffer, filename = 'face.jpg' } = request;

    // Build multipart/form-data with the raw image buffer
    const form = new FormData();
    form.append('file', imageBuffer, {
      filename,
      contentType: 'image/jpeg',
      knownLength: imageBuffer.length,
    });

    const url = `${this.baseUrl}/api/faces/verify`;
    this.logger.debug(`Calling AI service: POST ${url}`);

    try {
      const response = await firstValueFrom(
        this.httpService.post<FastApiVerifyPayload>(url, form, {
          headers: { ...form.getHeaders(), 'X-AI-Service-Key': this.apiKey },
          timeout: this.timeoutMs,
        }),
      );

      const data = response.data;

      // Fail-fast if mask_score is missing: do not silently default to 0
      if (typeof data.mask_score !== 'number') {
        this.logger.error(
          "AI service response missing required 'mask_score' field. Ensure smart-attendance-ai is updated.",
        );
        throw new InternalServerErrorException(
          "AI service response missing required 'mask_score' field",
        );
      }

      this.logger.debug(
        `AI service response: is_real=${data.is_real}, real_score=${data.real_score}, mask_score=${data.mask_score}`,
      );

      return {
        isReal: data.is_real,
        realScore: data.real_score,
        fakeScore: data.fake_score,
        maskScore: data.mask_score,
        sunglassesScore: data.sunglasses_score ?? 0.0,
        embedding: data.embedding,
        bbox: data.bbox,
      };
    } catch (err) {
      if (err instanceof InternalServerErrorException) {
        throw err;
      }

      // Narrow to AxiosError for structured HTTP error handling
      if (err instanceof AxiosError && err.response) {
        const status = err.response.status;
        const detail = err.response.data?.detail as
          | FastApiErrorDetail
          | undefined;
        const errorCode = detail?.error_code ?? '';

        this.logger.warn(
          `AI service returned HTTP ${status} [${errorCode}]: ${detail?.message ?? 'no detail'}`,
        );

        // ── 4xx — non-retryable validation failures ───────────────────────
        if (status === 400) {
          if (errorCode === 'FACE_NOT_FRONTAL') throw new FaceNotFrontalException();
          if (errorCode === 'MULTIPLE_FACES_DETECTED') {
            throw new MultipleFacesDetectedException();
          }
          if (errorCode === 'MASK_DETECTED') {
            throw new MaskDetectedException(detail?.mask_score ?? 1.0);
          }
          if (errorCode === 'SUNGLASSES_DETECTED') {
            throw new SunglassesDetectedException(
              detail?.sunglasses_score ?? 1.0,
            );
          }
          // Default 400 → NO_FACE_DETECTED
          throw new NoFaceDetectedException();
        }

        if (status === 403 && errorCode === 'SPOOF_DETECTED') {
          throw new LivenessFailedException(detail?.real_score ?? 0);
        }

        // Any other 4xx is a client error, should not be retried
        if (status >= 400 && status < 500) {
          throw new Error(
            `AI Service Client Error (${status}): ${detail?.message || 'unknown error'}`,
          );
        }

        // ── 5xx — transient, allow BullMQ to retry ────────────────────────
        this.logger.error(
          `AI service 5xx error (status=${status}) — marking retryable`,
        );
        throw new AiServiceUnavailableException(err);
      }

      // Network / timeout failures — also retryable
      this.logger.error(
        `AI service network failure: ${(err as Error).message}`,
      );
      throw new AiServiceUnavailableException(err as Error);
    }
  }
}
