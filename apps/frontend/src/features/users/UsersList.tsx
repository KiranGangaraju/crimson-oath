'use client';

import { UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useCallback } from 'react';
import { USER_STATUSES, type SortOrder, type UserSummary } from '@vellum/shared';
import { DataTable, type Column } from '@/components/data-display/DataTable';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { SearchBar } from '@/components/data-display/SearchBar';
import { SortControl } from '@/components/data-display/SortControl';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/shared/badges';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { api } from '@/lib/api/client';
import { formatDate, formatRelative } from '@/lib/format';
import { ROLES_KEY, USERS_KEY, fetchRoles } from './api';
import { InviteUserDialog } from './InviteUserDialog';

const DEFAULTS = { search: '', roleId: '', status: '', sortBy: 'createdAt', sortOrder: 'desc', page: '1', invite: '' };
const STATUS_LABELS = { PENDING: 'Pending', ACTIVE: 'Active', DEACTIVATED: 'Deactivated' } as const;
const SORT_OPTIONS = [
  { value: 'createdAt', label: 'Date joined' },
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'lastLoginAt', label: 'Last sign-in' },
  { value: 'status', label: 'Status' },
];

function PersonCell({ user }: { user: UserSummary }) {
  return (
    <Link href={`/users/${user.id}`} className="group flex items-center gap-3 rounded-sm">
      <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      <span className="min-w-0">
        <span className="block truncate font-medium group-hover:text-accent-text">{user.fullName}</span>
        <span className="block truncate text-xs text-ink-3">{user.email}</span>
      </span>
    </Link>
  );
}

function UsersTable() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const roles = useApiQuery(can('roles.read') ? ROLES_KEY : null, fetchRoles);
  const query = { search: state.search, roleId: state.roleId, status: state.status, sortBy: state.sortBy, sortOrder: state.sortOrder, page: state.page };
  const list = useApiQuery(`${USERS_KEY}:list:${JSON.stringify(query)}`, (signal) => api.list<UserSummary>('/users', { query: { ...query, pageSize: 20 }, signal }));
  const activeFilters = [state.roleId, state.status].filter(Boolean).length;
  const closeInvite = useCallback(() => update({ invite: '' }, false), [update]);

  const columns: Column<UserSummary>[] = [
    { key: 'name', header: 'Person', sortable: true, cell: (u) => <PersonCell user={u} /> },
    { key: 'role', header: 'Role', cell: (u) => u.role.name, hideBelow: 'md' },
    { key: 'department', header: 'Department', cell: (u) => u.department ?? <span className="text-ink-3">—</span>, hideBelow: 'xl' },
    { key: 'status', header: 'Status', sortable: true, cell: (u) => <StatusBadge status={u.status} /> },
    { key: 'lastLoginAt', header: 'Last sign-in', sortable: true, align: 'right', hideBelow: 'lg', cell: (u) => <span className="text-ink-2">{u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Never'}</span> },
    { key: 'createdAt', header: 'Joined', sortable: true, align: 'right', hideBelow: 'lg', cell: (u) => <span className="tabular text-ink-2">{formatDate(u.createdAt)}</span> },
  ];

  return (
    <PageContainer>
      <PageHeader kanji="仲間" kanjiMeaning="Comrades"
        eyebrow="Administration"
        title="People"
        description="Invite colleagues, assign roles and manage account access."
        actions={can('users.create') && <Button icon={<UserPlus className="size-4" />} onClick={() => update({ invite: '1' }, false)}>Invite person</Button>}
      />
      <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
        <FilterPanel
          activeCount={activeFilters}
          onClear={() => update({ roleId: '', status: '' })}
          search={<SearchBar value={state.search} onSearch={(search) => update({ search })} placeholder="Search name, email, department" label="Search people" />}
        >
          {roles.data && <Select aria-label="Role" value={state.roleId} onChange={(e) => update({ roleId: e.target.value })} placeholder="Any role" options={roles.data.map((r) => ({ value: r.id, label: r.name }))} />}
          <Select aria-label="Status" value={state.status} onChange={(e) => update({ status: e.target.value })} placeholder="Any status" options={USER_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />
          <SortControl options={SORT_OPTIONS} sortBy={state.sortBy} sortOrder={state.sortOrder as SortOrder} onChange={(sortBy, sortOrder) => update({ sortBy, sortOrder })} />
        </FilterPanel>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : (
          <DataTable
            caption="People"
            columns={columns}
            rows={list.data?.data}
            rowKey={(u) => u.id}
            loading={list.isLoading}
            refreshing={list.isFetching}
            sort={{ by: state.sortBy, order: state.sortOrder as SortOrder }}
            onSort={(sortBy, sortOrder) => update({ sortBy, sortOrder })}
            mobileCard={(u) => (
              <div className="flex items-center justify-between gap-3 p-4">
                <PersonCell user={u} />
                <StatusBadge status={u.status} />
              </div>
            )}
            empty={<EmptyState icon={<Users />} title="No people match" description="Try a different search or clear the filters." />}
          />
        )}
        {list.data && list.data.meta.total > 0 && <Pagination meta={list.data.meta} onPageChange={(page) => update({ page: String(page) }, false)} label="people" />}
      </section>
      {can('users.create') && <InviteUserDialog open={state.invite === '1'} onClose={closeInvite} />}
    </PageContainer>
  );
}

export function UsersList() {
  return (
    <RequirePermission permission="users.read">
      <UsersTable />
    </RequirePermission>
  );
}
