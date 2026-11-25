export function resolveLocale(value?: string | null): 'vi' | 'en' {
  return value === 'en' ? 'en' : 'vi';
}
