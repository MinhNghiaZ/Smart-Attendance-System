import Card from '@/components/ui/card';
import { cn } from '@/utils/cn';

interface WidgetProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  trend?: { value: number; isPositive: boolean };
  className?: string;
}

/**
 * Horizon-style stat widget card with optional trend indicator.
 * Inspired by Sellzy dashboard stat cards.
 */
export default function Widget({
  icon,
  title,
  subtitle,
  trend,
  className,
}: WidgetProps) {
  return (
    <Card
      className={cn('!flex-row flex-grow items-center rounded-[20px]', className)}
    >
      <div className="ml-[18px] flex h-[90px] w-auto flex-row items-center">
        <div className="rounded-full border border-gray-200 bg-white p-3 dark:border-navy-600 dark:bg-navy-700">
          <span className="flex items-center text-brand-500 dark:text-white">
            {icon}
          </span>
        </div>
      </div>

      <div className="ml-4 flex w-auto flex-col justify-center">
        <p className="font-dm text-sm font-medium text-gray-700 dark:text-gray-400">{title}</p>
        <div className="flex items-center gap-2">
          <h4 className="text-xl font-bold text-navy-700 dark:text-white">
            {subtitle}
          </h4>
          {trend && (
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-semibold',
                trend.isPositive
                  ? 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400'
                  : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
              )}
            >
              {trend.isPositive ? '+' : ''}
              {trend.value}%
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
