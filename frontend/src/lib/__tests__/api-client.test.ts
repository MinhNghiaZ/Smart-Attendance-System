import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { ErrorCode, ApiError } from '../errors';

const hoisted = vi.hoisted(() => ({
  mockRequest: vi.fn(),
  requestInterceptor: null as ((config: any) => any) | null,
  responseSuccessInterceptor: null as ((res: any) => any) | null,
  responseErrorInterceptor: null as ((err: any) => Promise<any>) | null,
}));

vi.mock('axios', () => {
  const instance: any = vi.fn((config: any) => hoisted.mockRequest(config));
  instance.request = (config: any) => hoisted.mockRequest(config);
  instance.interceptors = {
    request: {
      use: (fn: any) => {
        hoisted.requestInterceptor = fn;
      },
    },
    response: {
      use: (onFulfilled: any, onRejected: any) => {
        hoisted.responseSuccessInterceptor = onFulfilled;
        hoisted.responseErrorInterceptor = onRejected;
      },
    },
  };

  return {
    default: {
      create: vi.fn(() => instance),
      post: vi.fn(),
    },
  };
});

import { apiClient } from '../api-client';

describe('API Client Wrapper & Interceptors (api-client.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.cookie = 'NEXT_LOCALE=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    Object.defineProperty(window, 'location', {
      value: { href: 'http://localhost:3000/student/dashboard' },
      writable: true,
    });
  });

  it('executes GET, POST, PUT, PATCH, DELETE, and multipart UPLOAD requests', async () => {
    hoisted.mockRequest.mockResolvedValue({ data: { ok: true }, status: 200 });

    const getRes = await apiClient.get('/users');
    expect(getRes).toEqual({ data: { ok: true }, status: 200 });
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/users', method: 'GET' }),
    );

    await apiClient.post('/users', { username: 'u1' });
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: '/users',
        method: 'POST',
        data: { username: 'u1' },
      }),
    );

    await apiClient.put('/users/1', { fullName: 'N1' });
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/users/1', method: 'PUT' }),
    );

    await apiClient.patch('/users/1', { isActive: false });
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/users/1', method: 'PATCH' }),
    );

    await apiClient.delete('/users/1');
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/users/1', method: 'DELETE' }),
    );

    const blob = new Blob(['fake-image'], { type: 'image/jpeg' });
    await apiClient.upload('/biometrics/register', { file: blob, sessionId: 's1' });
    expect(hoisted.mockRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: '/biometrics/register',
        method: 'POST',
        timeout: 30000,
        headers: expect.objectContaining({
          'Content-Type': 'multipart/form-data',
        }),
      }),
    );
  });

  it('injects Accept-Language header from NEXT_LOCALE cookie in request interceptor', () => {
    expect(hoisted.requestInterceptor).toBeTypeOf('function');

    const cfgVi = hoisted.requestInterceptor!({ headers: {} });
    expect(cfgVi.headers['Accept-Language']).toBe('vi');

    document.cookie = 'NEXT_LOCALE=en';
    const cfgEn = hoisted.requestInterceptor!({ headers: {} });
    expect(cfgEn.headers['Accept-Language']).toBe('en');
  });

  it('handles timeout (ECONNABORTED), network errors, and automatic retry backoff', async () => {
    expect(hoisted.responseSuccessInterceptor!({ data: 1 })).toEqual({ data: 1 });

    // Timeout -> 408 TIMEOUT
    await expect(
      hoisted.responseErrorInterceptor!({ code: 'ECONNABORTED', config: {} }),
    ).rejects.toMatchObject({
      statusCode: 408,
      code: ErrorCode.TIMEOUT,
    });

    // Network Error -> 0 NETWORK_ERROR
    await expect(
      hoisted.responseErrorInterceptor!({ message: 'Offline', config: {} }),
    ).rejects.toMatchObject({
      statusCode: 0,
      code: ErrorCode.NETWORK_ERROR,
    });

    // Retry on network error when retries > 0
    hoisted.mockRequest.mockResolvedValueOnce({ data: 'recovered', status: 200 });
    const retryConfig = { url: '/ping', retries: 1, retryDelay: 5 };
    const retryRes = await hoisted.responseErrorInterceptor!({
      message: 'Transient',
      config: retryConfig,
    });
    expect(retryRes).toEqual({ data: 'recovered', status: 200 });
    expect(retryConfig.retries).toBe(0);
  });

  it('redirects to /unauthorized on 403 unless skipAuthRedirect is set', async () => {
    await expect(
      hoisted.responseErrorInterceptor!({
        response: { status: 403, data: {} },
        config: { url: '/admin/users' },
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(window.location.href).toBe('/unauthorized');

    window.location.href = 'http://localhost:3000/keep';
    await expect(
      hoisted.responseErrorInterceptor!({
        response: { status: 403, data: {} },
        config: { url: '/admin/users', skipAuthRedirect: true },
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(window.location.href).toBe('http://localhost:3000/keep');
  });

  it('performs silent token refresh on 401 and redirects to /login if refresh fails', async () => {
    // 1. Successful refresh -> retries original request
    vi.mocked(axios.post).mockResolvedValueOnce({ status: 200 });
    hoisted.mockRequest.mockResolvedValueOnce({ data: { retried: true }, status: 200 });

    const recovered = await hoisted.responseErrorInterceptor!({
      response: { status: 401, data: {} },
      config: { url: '/dashboard/student/stats' },
    });
    expect(axios.post).toHaveBeenCalledWith(
      '/api/auth/refresh',
      {},
      { withCredentials: true },
    );
    expect(recovered).toEqual({ data: { retried: true }, status: 200 });

    // 2. Failed refresh -> redirects to /login
    vi.mocked(axios.post).mockRejectedValueOnce(new Error('Refresh expired'));
    await expect(
      hoisted.responseErrorInterceptor!({
        response: { status: 401, data: {} },
        config: { url: '/dashboard/student/stats' },
      }),
    ).rejects.toThrow('Refresh expired');
    expect(window.location.href).toBe('/login');

    // 3. Silent refresh runs even when skipAuthRedirect is true, and on failure avoids window.location redirect
    window.location.href = 'http://localhost:3000/custom-stay';
    vi.mocked(axios.post).mockRejectedValueOnce(new Error('Refresh expired for custom route'));
    await expect(
      hoisted.responseErrorInterceptor!({
        response: { status: 401, data: {} },
        config: { url: '/custom-route', skipAuthRedirect: true },
      }),
    ).rejects.toThrow('Refresh expired for custom route');
    expect(window.location.href).toBe('http://localhost:3000/custom-stay');

    // 4. Does not redirect or reload when already on /login (prevents infinite reload loops)
    window.location.href = 'http://localhost:3000/login';
    (window.location as any).pathname = '/login';
    vi.mocked(axios.post).mockRejectedValueOnce(new Error('Refresh expired on login page'));
    await expect(
      hoisted.responseErrorInterceptor!({
        response: { status: 401, data: {} },
        config: { url: '/auth/me' },
      }),
    ).rejects.toThrow('Refresh expired on login page');
    expect(window.location.href).toBe('http://localhost:3000/login');
  });
});
