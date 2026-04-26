import { defineRouting } from 'next-intl/routing';
import { createNavigation } from 'next-intl/navigation';

export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: 'vi',
});

// Lightweight wrappers for Next.js navigation APIs
// that automatically handle locale in URLs
export const { Link, redirect, usePathname, useRouter } =
  createNavigation(routing);
