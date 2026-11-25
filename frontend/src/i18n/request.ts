import {getRequestConfig} from 'next-intl/server';
import {resolveLocale} from './locale';
import {cookies} from 'next/headers';

export default getRequestConfig(async () => {
  // Read locale from NEXT_LOCALE cookie, default to 'vi'
  const cookieStore = await cookies();
  const locale = resolveLocale(cookieStore.get('NEXT_LOCALE')?.value);

  return {
    locale,
    messages: (await import(`../locales/${locale}/common.json`)).default
  };
});
