'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Plus, Trash2, Users } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@bengo-hub/shared-ui-lib/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PageLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/common/page-header';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { CountRow } from '@/components/common/list-parts';
import { ProjectNotFound } from '@/components/common/not-found-state';
import { StaffPicker } from '@/components/common/staff-picker';
import { QADialog } from '@/components/qa/qa-dialog';
import { useAddStakeholder, useRemoveStakeholder, useStakeholders, useUpdateStakeholder } from '@/hooks/useTenderLeftovers';
import { useServicePermissions } from '@/hooks/usePermissions';
import { isNotFound } from '@/lib/api/errors';
import { PERMS } from '@/lib/auth/permissions';
import { stakeholderQuadrant } from '@/lib/tenders/leftovers';
import { cn } from '@/lib/utils';
import type { Level, Stakeholder, StakeholderInput, StakeholderKind } from '@/types/tender-leftovers';

const inputClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm';
const KIND_LABEL: Record<StakeholderKind, string> = { internal: 'Internal', client: 'Client', external: 'External' };
const KINDS: StakeholderKind[] = ['client', 'internal', 'external'];
const LEVELS: Level[] = ['low', 'medium', 'high'];
const LEVEL_LABEL: Record<Level, string> = { low: 'Low', medium: 'Medium', high: 'High' };

/** Add or edit one person; mounted with a key per entry, so it starts from that entry. */
function StakeholderDialog({
  orgSlug,
  projectId,
  entry,
  canPickStaff,
  onClose,
}: {
  orgSlug: string;
  projectId: string;
  entry: Stakeholder | null;
  canPickStaff: boolean;
  onClose: () => void;
}) {
  const [f, setF] = useState<Required<Pick<StakeholderInput, 'name' | 'kind' | 'user_id' | 'organisation' | 'role' | 'email' | 'phone' | 'influence' | 'interest' | 'notes'>>>(() => ({
    name: entry?.name ?? '',
    kind: entry?.kind ?? 'client',
    user_id: entry?.user_id ?? '',
    organisation: entry?.organisation ?? '',
    role: entry?.role ?? '',
    email: entry?.email ?? '',
    phone: entry?.phone ?? '',
    influence: entry?.influence ?? 'medium',
    interest: entry?.interest ?? 'medium',
    notes: entry?.notes ?? '',
  }));
  const add = useAddStakeholder(orgSlug, projectId);
  const update = useUpdateStakeholder(orgSlug, projectId);
  const pending = add.isPending || update.isPending;

  function save(e: React.FormEvent) {
    e.preventDefault();
    const body: StakeholderInput = { ...f, user_id: f.kind === 'internal' ? f.user_id : '' };
    if (entry) update.mutate({ id: entry.id, body }, { onSuccess: onClose });
    else add.mutate(body, { onSuccess: onClose });
  }

  return (
    <QADialog open onOpenChange={(o) => !o && onClose()} title={entry ? `Edit ${entry.name}` : 'Add a stakeholder'}>
      <form className="space-y-3" onSubmit={save}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Kind</span>
            <select className={inputClass} value={f.kind} onChange={(e) => setF((s) => ({ ...s, kind: e.target.value as StakeholderKind }))}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          {f.kind === 'internal' && canPickStaff && (
            <div className="text-sm">
              <span className="mb-1 block font-medium">Team member</span>
              <StaffPicker orgSlug={orgSlug} value={f.user_id} onChange={(id) => setF((s) => ({ ...s, user_id: id }))} />
            </div>
          )}
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Name *</span>
            <input required className={inputClass} value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Organisation</span>
            <input className={inputClass} value={f.organisation} onChange={(e) => setF((s) => ({ ...s, organisation: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Role</span>
            <input className={inputClass} value={f.role} onChange={(e) => setF((s) => ({ ...s, role: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Email</span>
            <input type="email" className={inputClass} value={f.email} onChange={(e) => setF((s) => ({ ...s, email: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Phone</span>
            <input type="tel" className={inputClass} value={f.phone} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Influence</span>
            <select className={inputClass} value={f.influence} onChange={(e) => setF((s) => ({ ...s, influence: e.target.value as Level }))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Interest</span>
            <select className={inputClass} value={f.interest} onChange={(e) => setF((s) => ({ ...s, interest: e.target.value as Level }))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block font-medium">Notes</span>
            <textarea rows={3} className={inputClass} value={f.notes} onChange={(e) => setF((s) => ({ ...s, notes: e.target.value }))} />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">Engagement: {stakeholderQuadrant(f.influence as Level, f.interest as Level)}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" className="h-11 sm:h-9" disabled={pending}>
            {entry ? 'Save' : 'Add'}
          </Button>
        </div>
      </form>
    </QADialog>
  );
}

/**
 * The stakeholder register (US-2.3): the client's people, the internal team and anyone else the
 * project answers to, with influence and interest. Drafted from the tender (client, owner and
 * committee) when a won tender becomes the project.
 */
export default function StakeholdersPage() {
  const params = useParams();
  const orgSlug = (params?.orgSlug as string) ?? '';
  const projectId = (params?.projectId as string) ?? '';
  const { can } = useServicePermissions();
  const canEdit = can(PERMS.projectsChange);
  // The staff picker reads GET /people, which needs one of these.
  const canPickStaff = can(PERMS.membersManage) || can(PERMS.rbacManage) || can(PERMS.tendersManage);
  const [kind, setKind] = useState<StakeholderKind | ''>('');
  const [editing, setEditing] = useState<Stakeholder | 'new' | null>(null);
  const [removing, setRemoving] = useState<Stakeholder | null>(null);
  const list = useStakeholders(orgSlug, projectId, kind);
  const remove = useRemoveStakeholder(orgSlug, projectId);

  const columns = useMemo<DataTableColumn<Stakeholder>[]>(() => {
    const cols: DataTableColumn<Stakeholder>[] = [
      {
        key: 'name',
        header: 'Name',
        primary: true,
        render: (s) => (
          <span className="min-w-0">
            <span className="font-medium">{s.name}</span>
            {(s.role || s.organisation) && <span className="block text-xs text-muted-foreground">{[s.role, s.organisation].filter(Boolean).join(', ')}</span>}
          </span>
        ),
      },
      { key: 'kind', header: 'Kind', accessor: (s) => s.kind, render: (s) => <Badge variant="outline">{KIND_LABEL[s.kind]}</Badge> },
      { key: 'influence', header: 'Influence', accessor: (s) => s.influence, render: (s) => LEVEL_LABEL[s.influence] },
      { key: 'interest', header: 'Interest', hideBelow: 'md', accessor: (s) => s.interest, render: (s) => LEVEL_LABEL[s.interest] },
      { key: 'engage', header: 'Engagement', hideBelow: 'md', accessor: (s) => stakeholderQuadrant(s.influence, s.interest) },
      { key: 'contact', header: 'Contact', hideBelow: 'lg', accessor: (s) => s.email || s.phone || '' },
    ];
    if (canEdit) {
      cols.push({
        key: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        exportable: false,
        mobileAction: true,
        render: (s) => (
          <span onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" className="h-10 w-10 p-0 text-destructive sm:h-8 sm:w-8" onClick={() => setRemoving(s)} aria-label={`Remove ${s.name}`}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </span>
        ),
      });
    }
    return cols;
  }, [canEdit]);

  if (list.isLoading) return <PageLoading />;
  if (list.isError) {
    if (isNotFound(list.error)) return <ProjectNotFound orgSlug={orgSlug} />;
    return <ErrorBanner message="The stakeholder register could not be loaded." />;
  }
  const rows = list.data?.data ?? [];
  const byKind = list.data?.by_kind;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stakeholders"
        back={{ href: `/${orgSlug}/projects/${projectId}`, label: 'Project' }}
        className="mb-0"
        actions={
          canEdit ? (
            <Button className="h-11 sm:h-9" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" aria-hidden />
              Add stakeholder
            </Button>
          ) : undefined
        }
      />
      {byKind && (
        <CountRow
          items={[
            { label: 'Client', value: byKind.client },
            { label: 'Internal', value: byKind.internal },
            { label: 'External', value: byKind.external },
          ]}
        />
      )}
      <div role="tablist" aria-label="Kind" className="flex gap-1 overflow-x-auto">
        {(['', ...KINDS] as (StakeholderKind | '')[]).map((k) => (
          <button
            key={k || 'all'}
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn('min-h-11 whitespace-nowrap rounded-md px-3 text-sm font-medium sm:min-h-9', kind === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
          >
            {k ? KIND_LABEL[k] : 'All'}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Users} title="No stakeholders yet" description={canEdit ? 'Add the people this project answers to.' : 'Nobody is in the register yet.'} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(s) => s.id}
          onRowClick={canEdit ? (s) => setEditing(s) : undefined}
          gridLines="rows"
          storageKey="projects-stakeholders-columns"
        />
      )}
      {editing && (
        <StakeholderDialog
          key={editing === 'new' ? 'new' : editing.id}
          orgSlug={orgSlug}
          projectId={projectId}
          entry={editing === 'new' ? null : editing}
          canPickStaff={canPickStaff}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? 'this person'}?`}
        description="They leave the stakeholder register; nothing else changes."
        confirmLabel="Remove"
        variant="danger"
        onConfirm={() => {
          if (removing) remove.mutate(removing.id, { onSuccess: () => setRemoving(null) });
        }}
      />
    </div>
  );
}
