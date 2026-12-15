export const PERMISSIONS = {
  DASHBOARD_READ: 'dashboard.read',
  USERS_READ: 'users.read',
  USERS_CREATE: 'users.create',
  USERS_UPDATE: 'users.update',
  USERS_DELETE: 'users.delete',
  ROLES_READ: 'roles.read',
  ROLES_MANAGE: 'roles.manage',
  DOCUMENTS_READ: 'documents.read',
  DOCUMENTS_CREATE: 'documents.create',
  DOCUMENTS_MANAGE: 'documents.manage',
  CATEGORIES_MANAGE: 'categories.manage',
  ACTIVITY_READ: 'activity.read',
  PROJECTS_READ: 'projects.read',
  PROJECTS_CREATE: 'projects.create',
  PROJECTS_MANAGE: 'projects.manage',
  CALENDAR_READ: 'calendar.read',
  CALENDAR_MANAGE: 'calendar.manage',
  LOGS_READ: 'logs.read',
  LOGS_MANAGE: 'logs.manage',
  NOTIFICATIONS_BROADCAST: 'notifications.broadcast',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[];

export interface PermissionDefinition {
  key: Permission;
  group: 'Workspace' | 'People' | 'Documents' | 'Projects' | 'Calendar' | 'Governance';
  label: string;
  description: string;
}

export const PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  { key: 'dashboard.read', group: 'Workspace', label: 'View dashboard', description: 'See workspace analytics and summaries.' },
  { key: 'activity.read', group: 'Workspace', label: 'View all activity', description: 'Audit every action across the workspace, not just your own.' },
  { key: 'users.read', group: 'People', label: 'View people', description: 'Browse the member directory and profiles.' },
  { key: 'users.create', group: 'People', label: 'Invite people', description: 'Create accounts and send invitations.' },
  { key: 'users.update', group: 'People', label: 'Edit people', description: 'Change details, roles and account status.' },
  { key: 'users.delete', group: 'People', label: 'Delete people', description: 'Permanently remove accounts and their files.' },
  { key: 'documents.read', group: 'Documents', label: 'View documents', description: 'Open documents you own or that are shared with you.' },
  { key: 'documents.create', group: 'Documents', label: 'Upload documents', description: 'Add new documents to the vault.' },
  { key: 'documents.manage', group: 'Documents', label: 'Manage all documents', description: 'Edit or delete any document regardless of owner.' },
  { key: 'categories.manage', group: 'Documents', label: 'Manage categories', description: 'Create, rename and remove document categories.' },
  { key: 'projects.read', group: 'Projects', label: 'View projects', description: 'Open projects you belong to and their task boards.' },
  { key: 'projects.create', group: 'Projects', label: 'Create projects', description: 'Start new projects and invite members to them.' },
  { key: 'projects.manage', group: 'Projects', label: 'Manage all projects', description: 'Edit, archive or delete any project and its tasks.' },
  { key: 'calendar.read', group: 'Calendar', label: 'Use the calendar', description: 'See events you are invited to and schedule your own.' },
  { key: 'calendar.manage', group: 'Calendar', label: 'Manage all events', description: 'Edit or cancel any event in the workspace.' },
  { key: 'logs.read', group: 'Governance', label: 'View API logs', description: 'Inspect API request logs, latency and error rates.' },
  { key: 'logs.manage', group: 'Governance', label: 'Manage logs', description: 'Purge logs and change the retention period.' },
  { key: 'notifications.broadcast', group: 'Governance', label: 'Send announcements', description: 'Broadcast a notification to everyone in the workspace.' },
  { key: 'roles.read', group: 'Governance', label: 'View roles', description: 'See roles and the permissions they grant.' },
  { key: 'roles.manage', group: 'Governance', label: 'Manage roles', description: 'Create roles and change their permissions.' },
];

export const SYSTEM_ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  MEMBER: 'member',
} as const;
export type SystemRoleKey = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES];

export const DEFAULT_ROLE_PERMISSIONS: Record<SystemRoleKey, readonly Permission[]> = {
  admin: ALL_PERMISSIONS,
  manager: [
    'dashboard.read',
    'activity.read',
    'users.read',
    'roles.read',
    'documents.read',
    'documents.create',
    'documents.manage',
    'categories.manage',
    'projects.read',
    'projects.create',
    'projects.manage',
    'calendar.read',
    'calendar.manage',
    'logs.read',
    'notifications.broadcast',
  ],
  member: ['dashboard.read', 'documents.read', 'documents.create', 'projects.read', 'projects.create', 'calendar.read'],
};

export const USER_STATUSES = ['PENDING', 'ACTIVE', 'DEACTIVATED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const DOCUMENT_VISIBILITIES = ['PRIVATE', 'SHARED', 'WORKSPACE'] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

export const VISIBILITY_LABELS: Record<DocumentVisibility, string> = {
  PRIVATE: 'Only me',
  SHARED: 'Specific people',
  WORKSPACE: 'Everyone in workspace',
};

export const PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
} as const;

export const FIELD_LIMITS = {
  nameMax: 60,
  emailMax: 254,
  jobTitleMax: 80,
  departmentMax: 80,
  phoneMax: 20,
  bioMax: 500,
  documentTitleMax: 160,
  documentDescriptionMax: 2000,
  tagMax: 32,
  tagsMax: 10,
  sharesMax: 50,
  roleNameMax: 50,
  roleDescriptionMax: 240,
  categoryNameMax: 40,
  categoryDescriptionMax: 240,
  searchMax: 100,
} as const;

export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

export const MB = 1024 * 1024;

export interface FileTypeDefinition {
  extension: string;
  mime: string;
  label: string;
  kind: 'pdf' | 'image' | 'text' | 'office';
}

export const DOCUMENT_FILE_TYPES: readonly FileTypeDefinition[] = [
  { extension: 'pdf', mime: 'application/pdf', label: 'PDF', kind: 'pdf' },
  { extension: 'png', mime: 'image/png', label: 'PNG image', kind: 'image' },
  { extension: 'jpg', mime: 'image/jpeg', label: 'JPEG image', kind: 'image' },
  { extension: 'jpeg', mime: 'image/jpeg', label: 'JPEG image', kind: 'image' },
  { extension: 'webp', mime: 'image/webp', label: 'WebP image', kind: 'image' },
  { extension: 'txt', mime: 'text/plain', label: 'Plain text', kind: 'text' },
  { extension: 'md', mime: 'text/markdown', label: 'Markdown', kind: 'text' },
  { extension: 'csv', mime: 'text/csv', label: 'CSV', kind: 'text' },
  {
    extension: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Word document',
    kind: 'office',
  },
  {
    extension: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    label: 'Excel spreadsheet',
    kind: 'office',
  },
  {
    extension: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    label: 'PowerPoint deck',
    kind: 'office',
  },
];

export const AVATAR_FILE_TYPES = DOCUMENT_FILE_TYPES.filter((t) =>
  ['png', 'jpg', 'jpeg', 'webp'].includes(t.extension),
);

export const UPLOAD_LIMITS = {
  documentMaxBytes: 25 * MB,
  avatarMaxBytes: 2 * MB,
} as const;

export const CATEGORY_COLORS = [
  'slate',
  'teal',
  'amber',
  'rose',
  'violet',
  'sky',
  'lime',
  'orange',
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const ACTIVITY_ACTIONS = {
  AUTH_REGISTER: 'auth.register',
  AUTH_LOGIN: 'auth.login',
  AUTH_LOGIN_FAILED: 'auth.login_failed',
  AUTH_LOCKED: 'auth.locked',
  AUTH_LOGOUT: 'auth.logout',
  AUTH_EMAIL_VERIFIED: 'auth.email_verified',
  AUTH_PASSWORD_RESET_REQUESTED: 'auth.password_reset_requested',
  AUTH_PASSWORD_RESET: 'auth.password_reset',
  AUTH_PASSWORD_CHANGED: 'auth.password_changed',
  AUTH_SESSION_REVOKED: 'auth.session_revoked',
  AUTH_TOKEN_REUSE: 'auth.token_reuse_detected',
  PROFILE_UPDATED: 'profile.updated',
  PROFILE_AVATAR_UPDATED: 'profile.avatar_updated',
  PROFILE_AVATAR_REMOVED: 'profile.avatar_removed',
  DOCUMENT_UPLOADED: 'document.uploaded',
  DOCUMENT_UPDATED: 'document.updated',
  DOCUMENT_REPLACED: 'document.file_replaced',
  DOCUMENT_DOWNLOADED: 'document.downloaded',
  DOCUMENT_DELETED: 'document.deleted',
  DOCUMENT_SHARED: 'document.shared',
  CATEGORY_CREATED: 'category.created',
  CATEGORY_UPDATED: 'category.updated',
  CATEGORY_DELETED: 'category.deleted',
  USER_CREATED: 'user.created',
  USER_UPDATED: 'user.updated',
  USER_ACTIVATED: 'user.activated',
  USER_DEACTIVATED: 'user.deactivated',
  USER_DELETED: 'user.deleted',
  ROLE_CREATED: 'role.created',
  ROLE_UPDATED: 'role.updated',
  ROLE_DELETED: 'role.deleted',
  PROJECT_CREATED: 'project.created',
  PROJECT_UPDATED: 'project.updated',
  PROJECT_ARCHIVED: 'project.archived',
  PROJECT_DELETED: 'project.deleted',
  PROJECT_MEMBERS_CHANGED: 'project.members_changed',
  TASK_CREATED: 'task.created',
  TASK_UPDATED: 'task.updated',
  TASK_MOVED: 'task.moved',
  TASK_DELETED: 'task.deleted',
  TASK_COMMENTED: 'task.commented',
  EVENT_CREATED: 'event.created',
  EVENT_UPDATED: 'event.updated',
  EVENT_DELETED: 'event.deleted',
  EVENT_RSVP: 'event.rsvp',
  LOGS_PURGED: 'logs.purged',
  LOGS_SETTINGS_UPDATED: 'logs.settings_updated',
  NOTIFICATION_BROADCAST: 'notification.broadcast',
} as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[keyof typeof ACTIVITY_ACTIONS];

export const ACTIVITY_LABELS: Record<ActivityAction, string> = {
  'auth.register': 'created an account',
  'auth.login': 'signed in',
  'auth.login_failed': 'failed to sign in',
  'auth.locked': 'was locked out after repeated failures',
  'auth.logout': 'signed out',
  'auth.email_verified': 'verified their email',
  'auth.password_reset_requested': 'requested a password reset',
  'auth.password_reset': 'reset their password',
  'auth.password_changed': 'changed their password',
  'auth.session_revoked': 'revoked a session',
  'auth.token_reuse_detected': 'triggered refresh-token reuse protection',
  'profile.updated': 'updated their profile',
  'profile.avatar_updated': 'changed their profile photo',
  'profile.avatar_removed': 'removed their profile photo',
  'document.uploaded': 'uploaded',
  'document.updated': 'edited',
  'document.file_replaced': 'replaced the file of',
  'document.downloaded': 'downloaded',
  'document.deleted': 'deleted',
  'document.shared': 'changed sharing on',
  'category.created': 'created category',
  'category.updated': 'updated category',
  'category.deleted': 'deleted category',
  'user.created': 'invited',
  'user.updated': 'updated',
  'user.activated': 'activated',
  'user.deactivated': 'deactivated',
  'user.deleted': 'deleted',
  'role.created': 'created role',
  'role.updated': 'updated role',
  'role.deleted': 'deleted role',
  'project.created': 'created project',
  'project.updated': 'updated project',
  'project.archived': 'archived project',
  'project.deleted': 'deleted project',
  'project.members_changed': 'changed members of',
  'task.created': 'created task',
  'task.updated': 'updated task',
  'task.moved': 'moved task',
  'task.deleted': 'deleted task',
  'task.commented': 'commented on',
  'event.created': 'scheduled',
  'event.updated': 'rescheduled',
  'event.deleted': 'cancelled',
  'event.rsvp': 'responded to',
  'logs.purged': 'purged API logs',
  'logs.settings_updated': 'changed log retention',
  'notification.broadcast': 'sent an announcement',
};

export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  REFRESH_RACE: 'REFRESH_RACE',
  FORBIDDEN: 'FORBIDDEN',
  CSRF_INVALID: 'CSRF_INVALID',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_DEACTIVATED: 'ACCOUNT_DEACTIVATED',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  FILE_REJECTED: 'FILE_REJECTED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  ENCRYPTION_KEY_INVALID: 'ENCRYPTION_KEY_INVALID',
  BUSINESS_RULE: 'BUSINESS_RULE',
  INTERNAL: 'INTERNAL',
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const COOKIE_NAMES = {
  access: 'vellum_at',
  refresh: 'vellum_rt',
  csrf: 'vellum_csrf',
  session: 'vellum_session',
} as const;

export const CSRF_HEADER = 'x-csrf-token';

/**
 * Application-layer payload encryption (on top of TLS). The browser and API agree on an AES-256-GCM key via
 * ECDH P-256; the API returns the key wrapped under a server secret, and the browser echoes that token in
 * ENCRYPTION.keyHeader. JSON bodies become { v, iv, ct } and query strings collapse into ENCRYPTION.queryParam.
 */
export const ENCRYPTION = {
  version: 1,
  keyHeader: 'x-enc-key',
  flagHeader: 'x-enc',
  queryParam: '_e',
  hkdfInfo: 'vellum-payload-v1',
  handshakePath: '/secure/handshake',
} as const;

export interface EncryptedPayload {
  v: 1;
  iv: string;
  ct: string;
}

export interface HandshakeResponse {
  publicKey: string;
  salt: string;
  keyToken: string;
  expiresAt: string;
}

// ─── Projects & tasks ────────────────────────────────────────────────────────

export const PROJECT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ROLES = ['OWNER', 'EDITOR', 'VIEWER'] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

// ─── Calendar ────────────────────────────────────────────────────────────────

export const EVENT_VISIBILITIES = ['PRIVATE', 'ATTENDEES', 'WORKSPACE'] as const;
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];

export const RSVP_STATUSES = ['PENDING', 'ACCEPTED', 'TENTATIVE', 'DECLINED'] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];

// ─── Notifications ───────────────────────────────────────────────────────────

export const NOTIFICATION_TYPES = {
  TASK_ASSIGNED: 'task.assigned',
  TASK_COMMENTED: 'task.commented',
  TASK_DUE_SOON: 'task.due_soon',
  PROJECT_ADDED: 'project.added',
  EVENT_INVITED: 'event.invited',
  EVENT_UPDATED: 'event.updated',
  EVENT_CANCELLED: 'event.cancelled',
  DOCUMENT_SHARED: 'document.shared',
  ANNOUNCEMENT: 'system.announcement',
} as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  'task.assigned': 'A task is assigned to me',
  'task.commented': 'Someone comments on my task',
  'task.due_soon': 'My task is due soon',
  'project.added': 'I am added to a project',
  'event.invited': 'I am invited to an event',
  'event.updated': 'An event I attend changes',
  'event.cancelled': 'An event I attend is cancelled',
  'document.shared': 'A document is shared with me',
  'system.announcement': 'Workspace announcements',
};

/** Accent palette shared by projects and calendar events (maps to --color-accent-* tokens). */
export const ACCENT_COLORS = ['sakura', 'ocean', 'forest', 'sunset', 'violet', 'gold', 'crimson', 'slate'] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];
