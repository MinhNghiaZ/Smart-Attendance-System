import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRoleFromToken, getDashboardPath } from '@/lib/utils/auth-redirect';

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;
  const role = getRoleFromToken(token);

  if (role) {
    redirect(getDashboardPath(role));
  }

  redirect('/login');
}
