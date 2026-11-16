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
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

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

// ── Refresh Queue State ────────────────────────────────────
// Khi access_token hết hạn, nhiều request đồng thời có thể cùng nhận 401.
// Chỉ cho phép MỘT lần refresh diễn ra; các request còn lại đứng chờ trong queue.
// Khi refresh xong → drain queue: retry tất cả hoặc reject tất cả.
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}> = [];

function drainQueue(error: unknown) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(null);
  });
  failedQueue = [];
}

// ── Response Interceptor ───────────────────────────────────
axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error: AxiosError) => {
    const originalConfig = error.config as RequestConfig & { _retry?: boolean };

    // Handle network errors & retries
    if (!error.response && originalConfig?.retries && originalConfig.retries > 0) {
      originalConfig.retries -= 1;
      const retryDelay = originalConfig.retryDelay || 1000;
      await sleep(retryDelay);
      return axiosInstance(originalConfig);
    }

    let apiError: ApiError;

    if (error.response) {
      const { status, data } = error.response;
      apiError = parseApiError(status, data as Record<string, unknown>);

      const isAuthEndpoint =
        originalConfig?.url?.includes('/auth/refresh') ||
        originalConfig?.url?.includes('/auth/login') ||
        originalConfig?.url?.includes('/auth/google') ||
        originalConfig?.url?.includes('/auth/verify-2fa') ||
        originalConfig?.url?.includes('/auth/reset-password');

      // ── Silent Token Refresh (Production Pattern) ────────────────────────
      // Điều kiện để thử refresh:
      //   1. Status là 401 (hết hạn hoặc không hợp lệ)
      //   2. Không phải request đã được đánh dấu retry (tránh vòng lặp vô tận)
      //   3. Không phải các endpoint auth khởi tạo (/login, /google, /verify-2fa, /refresh)
      if (
        status === 401 &&
        !originalConfig?._retry &&
        !isAuthEndpoint &&
        typeof window !== 'undefined'
      ) {
        // Nếu đang có một lần refresh diễn ra rồi → đứng chờ trong queue
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          }).then(() => axiosInstance(originalConfig))
            .catch((err) => Promise.reject(err));
        }

        // Đánh dấu để tránh retry loop
        originalConfig._retry = true;
        isRefreshing = true;

        try {
          // Gọi Route Handler proxy /api/auth/refresh
          // Route Handler sẽ forward cookie sang backend và set cookie mới về
          await axios.post('/api/auth/refresh', {}, { withCredentials: true });

          // Refresh thành công → giải phóng toàn bộ queue để retry
          drainQueue(null);

          // Retry request gốc với cookie mới
          return axiosInstance(originalConfig);
        } catch (refreshError) {
          // Refresh thất bại (RT hết hạn, bị revoke…) → reject toàn bộ queue
          drainQueue(refreshError);

          // Chỉ chuyển hướng về /login khi không có skipAuthRedirect VÀ không đang ở trang /login
          const currentPath =
            typeof window !== 'undefined'
              ? (window.location.pathname ?? (window.location.href ? new URL(window.location.href, 'http://localhost').pathname : ''))
              : '';

          if (
            !originalConfig?.skipAuthRedirect &&
            typeof window !== 'undefined' &&
            !currentPath.startsWith('/login')
          ) {
            window.location.href = '/login';
          }
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }

      // 403 → redirect trang unauthorized (không cần refresh)
      const currentPath403 =
        typeof window !== 'undefined'
          ? (window.location.pathname ?? (window.location.href ? new URL(window.location.href, 'http://localhost').pathname : ''))
          : '';

      if (
        status === 403 &&
        !originalConfig?.skipAuthRedirect &&
        typeof window !== 'undefined' &&
        !currentPath403.startsWith('/unauthorized')
      ) {
        window.location.href = '/unauthorized';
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
