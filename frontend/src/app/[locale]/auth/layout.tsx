export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-100 dark:bg-navy-900">
      {children}
    </div>
  );
}
