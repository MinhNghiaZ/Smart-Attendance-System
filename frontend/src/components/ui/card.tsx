import { cn } from '@/utils/cn';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  extra?: string;
}

export default function Card({ children, className, extra }: CardProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col rounded-[20px] bg-white bg-clip-border shadow-[14px_17px_40px_4px_rgba(112,144,176,0.08)]',
        'dark:!bg-navy-800 dark:text-white dark:shadow-none',
        className,
        extra
      )}
    >
      {children}
    </div>
  );
}
