import { redirect } from 'next/navigation';

export default function Home() {
  // Tạm thời tự động chuyển hướng trang gốc (/) sang trang Admin Dashboard
  redirect('/admin/dashboard');
}
