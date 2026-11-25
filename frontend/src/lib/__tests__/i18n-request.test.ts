import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => state.value === undefined ? undefined : { value: state.value } }),
}));
vi.mock('next-intl/server', () => ({ getRequestConfig: (config: unknown) => config }));

import config from '../../i18n/request';

describe('request locale and messages', () => {
  it.each([
    ['en', 'en', 'View photo'],
    ['vi', 'vi', 'Xem ảnh'],
    [undefined, 'vi', 'Xem ảnh'],
    ['en-US', 'vi', 'Xem ảnh'],
    ['fr', 'vi', 'Xem ảnh'],
  ])('loads the expected catalog for %s', async (cookie, locale, label) => {
    state.value = cookie;
    const result = await config({ requestLocale: Promise.resolve(undefined) });
    expect(result.locale).toBe(locale);
    expect(result.messages).toHaveProperty('Admin.LogsPage.viewPhoto', label);
  });
});
