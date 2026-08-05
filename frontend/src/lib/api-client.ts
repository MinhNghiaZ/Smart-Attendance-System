/**
 * 📡 API Client — HTTP wrapper trên axios với error handling tự động
 *
 * Features:
 * - Tự động parse response JSON (axios mặc định)
 * - Interceptor: 401 → redirect /login, 403 → redirect /unauthorized
 * - Retry logic cho network errors
 * - Chuẩn hóa error response qua AppError system
 */

import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from 'axios';
import { ApiError, ErrorCode, parseApiError } from './errors';

// ── Types ──────────────────────────────────────────────────
export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
}

export interface RequestConfig extends AxiosRequestConfig {
  /** If true, skip auto-redirect on 401/403 */
  skipAuthRedirect?: boolean;
  /** Number of retries for network errors. Default: 0 */
  retries?: number;
  /** Base delay between retries in ms (exponential backoff). Default: 1000 */
  retryDelay?: number;
}

// ── Constants ──────────────────────────────────────────────
const DEFAULT_TIMEOUT = 15000;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ── Axios Instance ─────────────────────────────────────────
const axiosInstance: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT,
  withCredentials: true, // Always send HttpOnly cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosInstance.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const localeMatch = document.cookie.match(new RegExp('(^| )NEXT_LOCALE=([^;]+)'));
    const locale = localeMatch ? localeMatch[2] : 'vi';
    if (config.headers) {
      config.headers['Accept-Language'] = locale;
    }
  }
  return config;
});

// Helper sleep
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ── Response Interceptor ───────────────────────────────────
axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error: AxiosError) => {
    const config = error.config as RequestConfig;
    
    // Handle network errors & retries
    if (!error.response && config?.retries && config.retries > 0) {
      config.retries -= 1;
      const retryDelay = config.retryDelay || 1000;
      await sleep(retryDelay);
      return axiosInstance(config);
    }

    // Prepare API Error mapping
    let apiError: ApiError;

    if (error.response) {
      const { status, data } = error.response;
      apiError = parseApiError(status, data as Record<string, unknown>);

      // Auto redirect
      if (!config?.skipAuthRedirect && typeof window !== 'undefined') {
        if (status === 401) {
          window.location.href = '/login';
        } else if (status === 403) {
          window.location.href = '/unauthorized';
        }
      }
    } else if (error.code === 'ECONNABORTED') {
      apiError = new ApiError(408, ErrorCode.TIMEOUT);
    } else {
      apiError = new ApiError(0, ErrorCode.NETWORK_ERROR, error.message);
    }

    return Promise.reject(apiError);
  }
);

// ── Core request wrapper ─────────────────────────────────────
async function request<T>(config: RequestConfig): Promise<ApiResponse<T>> {
  const response = await axiosInstance.request<T>(config);
  return {
    data: response.data,
    status: response.status,
  };
}

// ── Public API methods ─────────────────────────────────────
export const apiClient = {
  get<T>(endpoint: string, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>({ ...config, url: endpoint, method: 'GET' });
  },

  post<T>(endpoint: string, data?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>({ ...config, url: endpoint, method: 'POST', data });
  },

  put<T>(endpoint: string, data?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>({ ...config, url: endpoint, method: 'PUT', data });
  },

  patch<T>(endpoint: string, data?: unknown, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>({ ...config, url: endpoint, method: 'PATCH', data });
  },

  delete<T>(endpoint: string, config?: RequestConfig): Promise<ApiResponse<T>> {
    return request<T>({ ...config, url: endpoint, method: 'DELETE' });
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
    return request<T>({
      ...config,
      url: endpoint,
      method: 'POST',
      data: formData,
      headers: {
        ...config?.headers,
        'Content-Type': 'multipart/form-data',
      },
      timeout: config?.timeout ?? 30000, // Longer timeout for uploads
    });
  },
};
