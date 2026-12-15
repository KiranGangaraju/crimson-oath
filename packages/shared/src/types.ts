import type {
  ActivityAction,
  CategoryColor,
  DocumentVisibility,
  ErrorCode,
  Permission,
  UserStatus,
} from './constants';

export type SortOrder = 'asc' | 'desc';

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  data: T;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    statusCode: number;
    code: ErrorCode;
    message: string;
    details?: FieldError[];
    requestId?: string;
  };
}

export interface RoleRef {
  id: string;
  key: string;
  name: string;
}

export interface UserRef {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  department: string | null;
  status: UserStatus;
  emailVerified: boolean;
  role: RoleRef;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserDetail extends UserSummary {
  phone: string | null;
  bio: string | null;
  timezone: string | null;
  dateOfBirth: string | null;
  documentCount: number;
}

export interface CurrentUser extends UserDetail {
  permissions: Permission[];
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
}

export interface RoleDetail {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Permission[];
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  description: string | null;
  documentCount: number;
  createdAt: string;
}

export interface CategoryRef {
  id: string;
  name: string;
  color: CategoryColor;
}

export interface DocumentSummary {
  id: string;
  title: string;
  description: string | null;
  originalName: string;
  extension: string;
  mimeType: string;
  size: number;
  visibility: DocumentVisibility;
  tags: string[];
  reviewDate: string | null;
  category: CategoryRef | null;
  owner: UserRef;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  sharedWith: UserRef[];
  downloadCount: number;
  checksum: string;
}

export interface ActivityEntry {
  id: string;
  action: ActivityAction;
  entityType: string | null;
  entityId: string | null;
  entityLabel: string | null;
  metadata: Record<string, string | number | boolean | null>;
  actor: UserRef | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface DashboardSummary {
  documents: {
    accessible: number;
    owned: number;
    uploadedLast30Days: number;
    storageBytes: number;
    dueForReview: number;
  };
  people: { total: number; active: number; pending: number; deactivated: number } | null;
  activityLast7Days: number;
  uploadsByDay: { date: string; count: number }[];
  documentsByCategory: { id: string | null; name: string; color: CategoryColor | null; count: number }[];
  documentsByType: { kind: string; count: number; bytes: number }[];
  recentDocuments: DocumentSummary[];
  recentActivity: ActivityEntry[];
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  checks: Record<string, 'up' | 'down'>;
}
