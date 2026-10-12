import type { ClassListItem } from '../_types';

export function sortClasses(classes: ClassListItem[]): ClassListItem[] {
  const statusOrder: Record<string, number> = { ongoing: 0, upcoming: 1, finished: 2 };
  return [...classes].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
}
