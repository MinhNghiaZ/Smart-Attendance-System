import { cn } from '@/utils/cn';

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

const variantStyles: Record<BadgeVariant, string> = {
  success:
    'bg-horizon-green-50 text-horizon-green-500 dark:bg-horizon-green-500/20 dark:text-horizon-green-500',
  danger:
    'bg-horizon-red-50 text-horizon-red-500 dark:bg-horizon-red-500/20 dark:text-horizon-red-500',
  warning:
    'bg-horizon-orange-50 text-horizon-orange-500 dark:bg-horizon-orange-500/20 dark:text-horizon-orange-500',
  info: 'bg-horizon-blue-50 text-horizon-blue-500 dark:bg-horizon-blue-500/20 dark:text-horizon-blue-500',
  neutral:
    'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export default function Badge({
  children,
  variant = 'neutral',
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
