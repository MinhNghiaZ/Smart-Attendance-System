'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './components/layout/Sidebar';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import { getRoutesByLayout } from '@/config/routes';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const routes = getRoutesByLayout('/admin');

  // Extract active route name for breadcrumb
  const activeRoute =
    routes.find((r) => pathname.includes(`/admin/${r.path}`))?.path ||
    'Dashboard';

  return (
    <div className="flex h-full w-full bg-background-100 dark:bg-background-900">
      <Sidebar routes={routes} open={open} setOpen={setOpen} variant="admin" />

      {/* Navbar & Main Content */}
      <div className="h-full w-full font-dm dark:bg-navy-900">
        <main className="mx-2.5 flex-none transition-all dark:bg-navy-900 md:pr-2 xl:ml-[313px]">
          <div>
            <Navbar
              onOpenSidenav={() => setOpen(!open)}
              brandText={activeRoute}
            />
            <div className="mx-auto min-h-screen p-2 !pt-[10px] md:p-2">
              {children}
            </div>
            <div className="p-3">
              <Footer />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
