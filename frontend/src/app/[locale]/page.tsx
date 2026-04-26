'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';

export default function LocaleHomePage() {
  const t = useTranslations('common');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background-100 dark:bg-navy-900">
      <h1 className="text-4xl font-bold text-navy-700 dark:text-white">
        {t('appName')}
      </h1>
      <p className="text-gray-600 dark:text-gray-400">
        Chọn vai trò để tiếp tục / Select your role to continue
      </p>
      <div className="flex gap-4">
        <Link
          href="/admin/dashboard"
          className="rounded-xl bg-brand-500 px-6 py-3 font-medium text-white transition-all hover:bg-brand-600 hover:shadow-lg"
        >
          Admin
        </Link>
        <Link
          href="/teacher/dashboard"
          className="rounded-xl bg-horizon-blue-500 px-6 py-3 font-medium text-white transition-all hover:bg-horizon-blue-600 hover:shadow-lg"
        >
          Teacher
        </Link>
        <Link
          href="/student"
          className="rounded-xl bg-horizon-green-500 px-6 py-3 font-medium text-white transition-all hover:bg-horizon-green-600 hover:shadow-lg"
        >
          Student
        </Link>
      </div>
      <Link
        href="/auth/login"
        className="mt-4 text-sm text-gray-600 underline hover:text-brand-500 dark:text-gray-400"
      >
        Đăng nhập / Sign In
      </Link>
    </div>
  );
}
