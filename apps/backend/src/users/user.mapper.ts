import type { UserDetail, UserRef, UserSummary } from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';

export const userSummaryInclude = {
  role: { select: { id: true, key: true, name: true } },
} satisfies Prisma.UserInclude;

export type UserWithRole = Prisma.UserGetPayload<{ include: typeof userSummaryInclude }>;

export const userRefSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  avatarKey: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type UserRefRecord = Prisma.UserGetPayload<{ select: typeof userRefSelect }>;

export function avatarUrl(user: { id: string; avatarKey: string | null; updatedAt: Date }): string | null {
  return user.avatarKey ? `/users/${user.id}/avatar?v=${user.updatedAt.getTime().toString(36)}` : null;
}

export function toUserRef(user: UserRefRecord): UserRef {
  return {
    id: user.id,
    fullName: `${user.firstName} ${user.lastName}`,
    email: user.email,
    avatarUrl: avatarUrl(user),
  };
}

export function toUserSummary(user: UserWithRole): UserSummary {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`,
    avatarUrl: avatarUrl(user),
    jobTitle: user.jobTitle,
    department: user.department,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    role: user.role,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toUserDetail(user: UserWithRole, documentCount: number): UserDetail {
  return {
    ...toUserSummary(user),
    phone: user.phone,
    bio: user.bio,
    timezone: user.timezone,
    dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    documentCount,
  };
}

