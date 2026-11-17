'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { FileSignature, History, Pencil } from 'lucide-react';
import { formatDateTime } from '@bengo-hub/shared-ui-lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PageLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/common/page-header';
import { ProjectNotFound } from '@/components/common/not-found-state';
import { QADialog } from '@/components/qa/qa-dialog';
import { useCharter, useCharterVersion, useSaveCharter } from '@/hooks/useTenderLeftovers';
import { useServicePermissions } from '@/hooks/usePermissions';
import { errorBody, isNotFound } from '@/lib/api/errors';
import { PERMS } from '@/lib/auth/permissions';
import { charterError, charterForm, charterInput, type CharterForm } from '@/lib/tenders/leftovers';
import type { Charter } from '@/types/tender-leftovers';

const inputClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm';

const TEXT_FIELDS: { key: keyof CharterForm; label: string; list?: boolean; rows?: number }[] = [
  { key: 'purpose', label: 'Purpose', rows: 4 },
  { key: 'objectives', label: 'Objectives', list: true },
  { key: 'scope', label: 'Scope', rows: 3 },
  { key: 'out_of_scope', label: 'Out of scope', rows: 2 },
  { key: 'deliverables', label: 'Deliverables', list: true },
  { key: 'assumptions', label: 'Assumptions', list: true },
  { key: 'constraints', label: 'Constraints', list: true },
  { key: 'success_criteria', label: 'Success criteria', list: true },
];

function CharterBody({ c }: { c: Charter }) {
  const lists: [string, string[]][] = [
    ['Objectives', c.objectives],
    ['Deliverables', c.deliverables],
    ['Assumptions', c.assumptions],
    ['Constraints', c.constraints],
    ['Success criteria', c.success_criteria],
  ];
  return (
    <div className="grid gap-4 text-sm lg:grid-cols-2">
      <section className="lg:col-span-2">
        <h3 className="mb-1 font-medium">Purpose</h3>
        <p className="whitespace-pre-line text-muted-foreground">{c.purpose || 'Not set'}</p>
      </section>
      <section>
        <h3 className="mb-1 font-medium">Scope</h3>
        <p className="whitespace-pre-line text-muted-foreground">{c.scope || 'Not set'}</p>
      </section>
      <section>
        <h3 className="mb-1 font-medium">Out of scope</h3>
        <p className="whitespace-pre-line text-muted-foreground">{c.out_of_scope || 'Not set'}</p>
      </section>
      {lists.map(([label, items]) => (
        <section key={label}>
          <h3 className="mb-1 font-medium">{label}</h3>
          {items?.length ? (
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              {items.map((it, i) => (
                <li key={i}>{it}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">None</p>
          )}
        </section>
      ))}
      {c.sponsor && (
        <section>
          <h3 className="mb-1 font-medium">Sponsor</h3>
          <p className="text-muted-foreground">{c.sponsor}</p>
        </section>
      )}
    </div>
  );
}

/** The edit form; mounted with the current version as its key, so it starts from it. */
function CharterEditor({ orgSlug, projectId, charter, onClose }: { orgSlug: string; projectId: string; charter: Charter | null; onClose: () => void }) {
  const [f, setF] = useState<CharterForm>(() => charterForm(charter));
  const [error, setError] = useState<string | null>(null);
  const save = useSaveCharter(orgSlug, projectId);

  return (
    <QADialog open onOpenChange={(o) => !o && onClose()} title={charter ? `Edit the charter (version ${charter.version})` : 'Write the charter'} description="Lists take one item per line. Saving makes the next version." className="sm:max-w-3xl">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const input = charterInput(f);
          const problem = charterError(input);
          if (problem) {
            setError(problem);
            return;
          }
          setError(null);
          save.mutate(input, {
            onSuccess: onClose,
            onError: (err) => {
              if (errorBody(err)?.code === 'charter_version_conflict') setError('Someone saved a newer version. Close, reload and edit again.');
            },
          });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {TEXT_FIELDS.map((fld) => (
            <label key={fld.key} className={fld.key === 'purpose' ? 'block text-sm sm:col-span-2' : 'block text-sm'}>
              <span className="mb-1 block font-medium">{fld.label}</span>
              <textarea
                rows={fld.rows ?? 4}
                className={inputClass}
                placeholder={fld.list ? 'One per line' : undefined}
                value={f[fld.key] as string}
                onChange={(e) => setF((s) => ({ ...s, [fld.key]: e.target.value }))}
              />
            </label>
          ))}
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Sponsor</span>
            <input className={inputClass} value={f.sponsor} onChange={(e) => setF((s) => ({ ...s, sponsor: e.target.value }))} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">What changed</span>
            <input className={inputClass} value={f.change_note} onChange={(e) => setF((s) => ({ ...s, change_note: e.target.value }))} placeholder="Shown in the history" />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" className="h-11 sm:h-9" disabled={save.isPending}>
            {save.isPending ? 'Saving...' : 'Save new version'}
          </Button>
        </div>
      </form>
    </QADialog>
  );
}

function VersionDialog({ orgSlug, projectId, version, onClose }: { orgSlug: string; projectId: string; version: number; onClose: () => void }) {
  const v = useCharterVersion(orgSlug, projectId, version);
  return (
    <QADialog open onOpenChange={(o) => !o && onClose()} title={`Charter version ${version}`} className="sm:max-w-3xl">
      {v.isLoading ? <PageLoading /> : v.data ? <CharterBody c={v.data} /> : <ErrorBanner message="This version could not be loaded." />}
    </QADialog>
  );
}

/**
 * The project charter (US-2.2): why the project exists, its objectives, scope and deliverables.
 * Drafted from the tender when a won tender becomes the project; every save is a new version and
 * earlier versions stay readable.
 */
export default function CharterPage() {
  const params = useParams();
  const orgSlug = (params?.orgSlug as string) ?? '';
  const projectId = (params?.projectId as string) ?? '';
  const { can } = useServicePermissions();
  const canEdit = can(PERMS.projectsChange);
  const charter = useCharter(orgSlug, projectId);
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);

  if (charter.isLoading) return <PageLoading />;
  if (charter.isError) {
    if (isNotFound(charter.error)) return <ProjectNotFound orgSlug={orgSlug} />;
    return <ErrorBanner message="The charter could not be loaded." />;
  }
  const c = charter.data?.charter ?? null;
  const history = charter.data?.history ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Charter"
        subtitle={c ? `Version ${c.version}${c.tender_number ? `, drafted from tender ${c.tender_number}` : ''}` : undefined}
        back={{ href: `/${orgSlug}/projects/${projectId}`, label: 'Project' }}
        className="mb-0"
        actions={
          canEdit ? (
            <Button className="h-11 sm:h-9" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden />
              {c ? 'Edit' : 'Write the charter'}
            </Button>
          ) : undefined
        }
      />
      {c ? (
        <Card>
          <CardContent className="pt-6">
            <CharterBody c={c} />
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={FileSignature} title="No charter yet" description="A project made from a won tender starts with a drafted charter. Write one to agree the purpose and scope." />
      )}

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <History className="h-4 w-4" aria-hidden />
              Versions
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="divide-y divide-border text-sm">
              {history.map((h) => (
                <li key={h.version} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    <span className="font-medium">Version {h.version}</span>
                    <span className="text-muted-foreground">
                      {' '}
                      by {h.source === 'tender' ? 'the tender conversion' : h.updated_by_name || 'a teammate'}, {formatDateTime(h.updated_at)}
                    </span>
                    {h.change_note && <span className="block text-xs text-muted-foreground">{h.change_note}</span>}
                  </span>
                  {c && h.version !== c.version && (
                    <Button variant="outline" className="h-10 self-start sm:h-8" onClick={() => setViewing(h.version)}>
                      View
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {editing && <CharterEditor key={c?.version ?? 0} orgSlug={orgSlug} projectId={projectId} charter={c} onClose={() => setEditing(false)} />}
      {viewing !== null && <VersionDialog orgSlug={orgSlug} projectId={projectId} version={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
