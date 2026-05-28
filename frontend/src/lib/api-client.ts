/**
 * 📡 API Client — HTTP wrapper trên fetch() với error handling tự động
 *
 * Features:
 * - Tự động parse response JSON
 * - Interceptor: 401 → redirect /login, 403 → redirect /unauthorized
 * - Retry logic cho network errors (configurable)
 * - Timeout mặc định 15s
 * - Chuẩn hóa error response qua AppError system
 */

import { ApiError, ErrorCode, parseApiError } from './errors';

// ── Types ──────────────────────────────────────────────────
export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
}

interface RequestConfig extends Omit<RequestInit, 'body'> {
  /** Timeout in milliseconds. Default: 15000 */
  timeout?: number;
  /** Number of retries for network errors. Default: 0 */
  retries?: number;
  /** Base delay between retries in ms (exponential backoff). Default: 1000 */
  retryDelay?: number;
  /** If true, skip auto-redirect on 401/403 */
  skipAuthRedirect?: boolean;
  /** Request body — will be JSON.stringify'd unless it's FormData */
  body?: unknown;
}

// ── Constants ──────────────────────────────────────────────
const DEFAULT_TIMEOUT = 15000;
const DEFAULT_RETRIES = 0;
const DEFAULT_RETRY_DELAY = 1000;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ── Core fetch wrapper ─────────────────────────────────────
async function request<T>(
  endpoint: string,
  config: RequestConfig = {},
): Promise<ApiResponse<T>> {
  const {
    timeout = DEFAULT_TIMEOUT,
    retries = DEFAULT_RETRIES,
    retryDelay = DEFAULT_RETRY_DELAY,
    skipAuthRedirect = false,
    body,
    headers: customHeaders,
    ...restConfig
  } = config;

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  // Build headers
  const headers: Record<string, string> = {};
  if (!(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (customHeaders) {
    Object.assign(headers, customHeaders);
  }

  // Build request body
  let processedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    processedBody = body;
  } else if (body !== undefined) {
    processedBody = JSON.stringify(body);
  }

  const fetchOptions: RequestInit = {
    ...restConfig,
    headers,
    body: processedBody,
    credentials: 'include', // Always send HttpOnly cookies
  };

  // Execute with retry logic
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, fetchOptions, timeout);
      return await handleResponse<T>(response, skipAuthRedirect);
    } catch (error) {
      lastError = error as Error;

      // Only retry on network errors, not on API errors
      if (error instanceof ApiError) {
        throw error;
      }

      // Don't retry on last attempt
      if (attempt < retries) {
        const delay = retryDelay * Math.pow(2, attempt); // Exponential backoff
        await sleep(delay);
      }
    }
  }

  // All retries exhausted
  if (lastError instanceof ApiError) throw lastError;
  throw new ApiError(0, ErrorCode.NETWORK_ERROR, lastError?.message);
}

// ── Fetch with timeout ─────────────────────────────────────
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeout: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, ErrorCode.TIMEOUT);
    }
    throw new ApiError(0, ErrorCode.NETWORK_ERROR);
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Response handler ───────────────────────────────────────
async function handleResponse<T>(
  response: Response,
  skipAuthRedirect: boolean,
): Promise<ApiResponse<T>> {
  // Handle auth redirects (client-side only)
  if (!skipAuthRedirect && typeof window !== 'undefined') {
    if (response.status === 401) {
      // Token expired or invalid — redirect to login
      window.location.href = '/login';
      throw new ApiError(401, ErrorCode.TOKEN_EXPIRED);
    }
    if (response.status === 403) {
      window.location.href = '/unauthorized';
      throw new ApiError(403, ErrorCode.FORBIDDEN);
    }
  }

  // Try to parse JSON body
  let body: Record<string, unknown> | undefined;
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    try {
      body = await response.json();
    } catch {
      // Non-JSON response — that's ok
    }
  }

  // Handle error responses
  if (!response.ok) {
    throw parseApiError(response.status, body);
  }

  return {
    data: (body as unknown as T) ?? (undefined as unknown as T),
    status: response.status,
  };
}

// ── Helper ─────────────────────────────────────────────────
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Public API methods ─────────────────────────────────────
export const apiClient = {
  get<T>(endpoint: string, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>(endpoint, { ...config, method: 'GET' });
  },

  post<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>(endpoint, { ...config, method: 'POST', body });
  },

  put<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>(endpoint, { ...config, method: 'PUT', body });
  },

  patch<T>(endpoint: string, body?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>(endpoint, { ...config, method: 'PATCH', body });
  },

  delete<T>(endpoint: string, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>(endpoint, { ...config, method: 'DELETE' });
  },

  /**
   * Upload file via multipart/form-data.
   * Tự động tạo FormData từ object { key: File | string }.
   */
  upload<T>(
    endpoint: string,
    data: Record<string, File | Blob | string>,
    config?: RequestConfig,
  ): Promise<ApiResponse<T>> {
    const formData = new FormData();
    for (const [key, value] of Object.entries(data)) {
      formData.append(key, value);
    }
    return request<T>(endpoint, {
      ...config,
      method: 'POST',
      body: formData,
      timeout: config?.timeout ?? 30000, // Longer timeout for uploads
    });
  },
};
