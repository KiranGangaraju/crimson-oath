import type { Permission } from '@vellum/shared';
import { Activity, FileText, LayoutDashboard, ShieldCheck, Tags, UserRound, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  section: 'Workspace' | 'Administration';
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, permission: 'dashboard.read', section: 'Workspace' },
  { href: '/documents', label: 'Documents', icon: FileText, permission: 'documents.read', section: 'Workspace' },
  { href: '/activity', label: 'Activity', icon: Activity, section: 'Workspace' },
  { href: '/profile', label: 'Profile', icon: UserRound, section: 'Workspace' },
  { href: '/users', label: 'People', icon: Users, permission: 'users.read', section: 'Administration' },
  { href: '/roles', label: 'Roles', icon: ShieldCheck, permission: 'roles.read', section: 'Administration' },
  { href: '/documents/categories', label: 'Categories', icon: Tags, permission: 'categories.manage', section: 'Administration' },
];
