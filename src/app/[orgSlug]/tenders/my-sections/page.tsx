'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ListChecks } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@bengo-hub/shared-ui-lib/data-table';
import { formatDate } from '@bengo-hub/shared-ui-lib/format';
import { PageHeader } from '@/components/common/page-header';
import { CountRow, ListError, ShowMore } from '@/components/common/list-parts';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageLoading } from '@/components/ui/loading';
import { useMySections } from '@/hooks/useTenderLeftovers';
import { SECTION_STATUS_LABEL, type SectionStatus } from '@/lib/tenders/logic';
import { dueLabel } from '@/lib/tenders/leftovers';
import { cn } from '@/lib/utils';
import type { MySection } from '@/types/tender-leftovers';

type RoleFilter = '' | 'assignee' | 'reviewer';
const ROLE_TABS: { value: RoleFilter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'assignee', label: 'Writing' },
  { value: 'reviewer', label: 'Reviewing' },
];

/**
 * My sections (US-1.7): every tender section the signed-in user writes or reviews, soonest due
 * first, so nobody has to open each tender to find their work. Open hides approved sections.
 */
export default function MySectionsPage() {
  const params = useParams();
  const router = useRouter();
  const orgSlug = (params?.orgSlug as string) ?? '';
  const [role, setRole] = useState<RoleFilter>('');
  const [openOnly, setOpenOnly] = useState(true);
  const list = useMySections(orgSlug, { ...(role ? { role } : {}), ...(openOnly ? { status: 'open' } : {}) });

  const columns = useMemo<DataTableColumn<MySection>[]>(
    () => [
      {
        key: 'title',
        header: 'Section',
        primary: true,
        render: (s) => (
          <span className="min-w-0">
            <span className="font-medium">{s.title}</span>
            <span className="block text-xs text-muted-foreground">
              {s.tender_number} · {s.tender_title}
            </span>
          </span>
        ),
      },
      { key: 'role', header: 'You', accessor: (s) => s.role, render: (s) => (s.role === 'assignee' ? 'Writing' : 'Reviewing') },
      {
        key: 'status',
        header: 'Status',
        accessor: (s) => s.status,
        render: (s) => <Badge status={s.status}>{SECTION_STATUS_LABEL[s.status as SectionStatus] ?? s.status}</Badge>,
      },
      {
        key: 'due',
        header: 'Due',
        accessor: (s) => s.due_date ?? '',
        render: (s) => {
          const label = s.status === 'approved' ? '' : dueLabel(s.due_date);
          return (
            <span>
              {formatDate(s.due_date ?? null, null, { fallback: '-' })}
              {label && <span className={cn('block text-xs', label.startsWith('Overdue') ? 'text-destructive' : 'text-muted-foreground')}>{label}</span>}
            </span>
          );
        },
      },
      {
        key: 'other',
        header: 'With',
        hideBelow: 'md',
        accessor: (s) => (s.role === 'assignee' ? s.reviewer_name : s.assignee_name),
        render: (s) => (s.role === 'assignee' ? s.reviewer_name || 'Any tender manager' : s.assignee_name || 'Nobody'),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader title="My sections" subtitle="The bid sections you write or review, across tenders" back={{ href: `/${orgSlug}/tenders`, label: 'Tenders' }} className="mb-0" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Your role" className="flex gap-1 overflow-x-auto">
          {ROLE_TABS.map((t) => (
            <button
              key={t.value || 'all'}
              role="tab"
              aria-selected={role === t.value}
              onClick={() => setRole(t.value)}
              className={cn(
                'min-h-11 whitespace-nowrap rounded-md px-3 text-sm font-medium sm:min-h-9',
                role === t.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          Hide approved sections
        </label>
      </div>

      {list.isLoading ? (
        <PageLoading />
      ) : list.isError ? (
        <ListError error={list.error} title="Your sections could not be loaded." onRetry={() => void list.refetch()} />
      ) : list.sections.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={openOnly ? 'Nothing waiting on you' : 'No sections yet'}
          description="Sections show here when a tender manager assigns you one to write or review."
          action={
            <Link href={`/${orgSlug}/tenders`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Go to tenders
            </Link>
          }
        />
      ) : (
        <>
          <CountRow items={[{ label: openOnly ? 'Open sections' : 'Sections', value: list.total }]} />
          <DataTable
            columns={columns}
            rows={list.sections}
            rowKey={(s) => s.id}
            onRowClick={(s) => router.push(`/${orgSlug}/tenders/${s.tender_id}/sections`)}
            gridLines="rows"
            storageKey="projects-my-sections-columns"
          />
          <ShowMore show={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} />
        </>
      )}
    </div>
  );
}
