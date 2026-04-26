import { ReactElement } from 'react';
import type { UserRole } from './auth';

export interface NavRoute {
  name: string;           // i18n key (e.g. 'nav.dashboard')
  path: string;           // relative path (e.g. 'dashboard')
  icon: ReactElement;
  layout: string;         // e.g. '/admin', '/teacher', '/student'
  secondary?: boolean;    // secondary style (gradient navbar)
  roles: UserRole[];      // which roles can see this route
  group?: string;         // nav group label
}
