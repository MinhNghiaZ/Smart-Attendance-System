/**
 * Format a date string to locale-friendly display
 */
export function formatDate(dateStr: string, locale: string = 'vi'): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Format a number with thousand separators
 */
export function formatNumber(num: number, locale: string = 'vi'): string {
  return num.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
}

/**
 * Format percentage
 */
export function formatPercent(num: number): string {
  return `${num.toFixed(1)}%`;
}

/**
 * Get relative time (e.g. "2 minutes ago")
 */
export function timeAgo(dateStr: string, locale: string = 'vi'): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (locale === 'vi') {
    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return `${diffDays} ngày trước`;
  }

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}
