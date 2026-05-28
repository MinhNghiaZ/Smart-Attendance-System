import { redirect } from 'next/navigation';

export default function Home() {
  // Tạm thời tự động chuyển hướng trang gốc (/) sang trang đăng nhập (/login)
  redirect('/login');
}
