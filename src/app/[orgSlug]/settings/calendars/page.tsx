'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { CalendarCheck, CalendarX, Link2, RefreshCw } from 'lucide-react';
import { formatDate } from '@bengo-hub/shared-ui-lib/format';
import { RequirePermission } from '@/components/auth/require-permission';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PageLoading } from '@/components/ui/loading';
import {
  calendarError,
  useCalendarSettings,
  useCalendarStatus,
  useCompleteCalendar,
  useConnectCalendar,
  useDisconnectCalendar,
  useSyncCalendarNow,
} from '@/hooks/useCalendars';
import { useProjects } from '@/hooks/useProjects';
import { PERMS } from '@/lib/auth/permissions';
import {
  CONNECT_ORG_KEY,
  calendarErrorText,
  cardState,
  isProviderConsentUrl,
  providerLabel,
  reasonText,
  syncSummary,
  type CalendarConnection,
  type CalendarSettings,
  type ProviderStatus,
} from '@/lib/integrations/calendars';

const ZONES = ['Africa/Nairobi', 'Africa/Kampala', 'Africa/Dar_es_Salaam', 'Africa/Kigali', 'Africa/Addis_Ababa', 'Africa/Lagos', 'Africa/Johannesburg', 'Europe/London', 'UTC'];

const stateBadge: Record<string, { text: string; className: string }> = {
  connected: { text: 'Connected', className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200' },
  reauth: { text: 'Connect again', className: 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200' },
  disconnected: { text: 'Not connected', className: 'bg-secondary text-secondary-foreground' },
  not_configured: { text: 'Not set up yet', className: 'bg-muted text-muted-foreground' },
};

/** The settings form of one connection; keyed by the saved settings, so a save resets it. */
function SettingsForm({ orgSlug, connection }: { orgSlug: string; connection: CalendarConnection }) {
  const [draft, setDraft] = useState<CalendarSettings>(connection.settings);
  const save = useCalendarSettings(orgSlug);
  const projects = useProjects(orgSlug, { limit: 100 });
  const list = projects.data?.data ?? [];
  const chosen = new Set(draft.project_ids);
  const toggleProject = (id: string) =>
    setDraft((d) => ({ ...d, project_ids: chosen.has(id) ? d.project_ids.filter((p) => p !== id) : [...d.project_ids, id] }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ provider: connection.provider, settings: draft });
      }}
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">What syncs</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={draft.sync_tasks} onChange={(e) => setDraft({ ...draft, sync_tasks: e.target.checked })} />
          Due dates of tasks assigned to me
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={draft.sync_milestones} onChange={(e) => setDraft({ ...draft, sync_milestones: e.target.checked })} />
          Milestones of projects I own or manage
        </label>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Projects</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={draft.project_ids.length === 0} onChange={(e) => e.target.checked && setDraft({ ...draft, project_ids: [] })} />
          All my projects
        </label>
        {list.length > 0 && (
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
            {list.map((p) => (
              <label key={p.id} className="flex min-h-10 items-center gap-3 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-primary" checked={chosen.has(p.id)} onChange={() => toggleProject(p.id)} />
                <span className="truncate">{p.name}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Time zone</span>
        <select
          className="h-11 w-full rounded-md border bg-background px-3 sm:w-72"
          value={draft.time_zone}
          onChange={(e) => setDraft({ ...draft, time_zone: e.target.value })}
        >
          {(ZONES.includes(draft.time_zone) ? ZONES : [draft.time_zone, ...ZONES]).map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" disabled={save.isPending} className="w-full sm:w-auto">
        {save.isPending ? 'Saving' : 'Save'}
      </Button>
    </form>
  );
}

function ProviderCard({ orgSlug, status }: { orgSlug: string; status: ProviderStatus }) {
  const state = cardState(status);
  const connect = useConnectCalendar(orgSlug);
  const syncNow = useSyncCalendarNow(orgSlug);
  const disconnect = useDisconnectCalendar(orgSlug);
  const [confirming, setConfirming] = useState(false);
  const [keepEvents, setKeepEvents] = useState(false);
  const badge = stateBadge[state];
  const c = status.connection;

  const startConnect = () => {
    try {
      sessionStorage.setItem(CONNECT_ORG_KEY, orgSlug);
    } catch {
      // Private mode: the callback page then asks the person to open Calendars again.
    }
    connect.mutate(status.provider, {
      onSuccess: (url) => {
        if (isProviderConsentUrl(url)) window.location.assign(url);
      },
    });
  };

  return (
    <Card data-testid={`calendar-${status.provider}`}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{providerLabel(status.provider)}</CardTitle>
          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.text}</span>
        </div>
        <CardDescription>
          {state === 'not_configured' && reasonText(status.reason)}
          {state === 'disconnected' && 'Connect to see your task due dates and milestones in this calendar. Projects only adds and updates its own events; it never reads your other events.'}
          {state === 'reauth' && 'The calendar stopped accepting the saved sign in. Connect again to resume syncing.'}
          {state === 'connected' && c && syncSummary(c.settings)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {c && (
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            {c.account_email && (
              <div>
                <dt className="text-muted-foreground">Account</dt>
                <dd className="break-all">{c.account_email}</dd>
              </div>
            )}
            <div>
              <dt className="text-muted-foreground">Last full sync</dt>
              <dd>{c.last_synced_at ? formatDate(c.last_synced_at) : 'Not yet'}</dd>
            </div>
            {c.last_error && (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Last problem</dt>
                <dd>{c.last_error}</dd>
              </div>
            )}
          </dl>
        )}
        {(state === 'disconnected' || state === 'reauth') && (
          <Button onClick={startConnect} disabled={connect.isPending} className="w-full sm:w-auto">
            <Link2 className="mr-2 h-4 w-4" />
            {state === 'reauth' ? 'Connect again' : 'Connect'}
          </Button>
        )}
        {state === 'connected' && c && (
          <>
            <SettingsForm key={JSON.stringify(c.settings)} orgSlug={orgSlug} connection={c} />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => syncNow.mutate(status.provider)} disabled={syncNow.isPending} className="w-full sm:w-auto">
                <RefreshCw className="mr-2 h-4 w-4" /> Sync now
              </Button>
              <Button variant="outline" onClick={() => setConfirming(true)} className="w-full sm:w-auto">
                <CalendarX className="mr-2 h-4 w-4" /> Disconnect
              </Button>
            </div>
          </>
        )}
        {c && confirming && (
          <div role="alertdialog" aria-label="Disconnect calendar" className="space-y-3 rounded-md border p-3">
            <p className="text-sm">Disconnect {providerLabel(status.provider)}? Projects forgets the sign in and stops syncing.</p>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-primary" checked={keepEvents} onChange={(e) => setKeepEvents(e.target.checked)} />
              Keep the events already in my calendar
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="destructive"
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate({ provider: status.provider, keepEvents }, { onSuccess: () => setConfirming(false) })}
                className="w-full sm:w-auto"
              >
                Disconnect
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CalendarsContent() {
  const params = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const orgSlug = (params?.orgSlug as string) ?? '';
  const status = useCalendarStatus(orgSlug);
  const complete = useCompleteCalendar(orgSlug);
  const code = search?.get('code') ?? '';
  const state = search?.get('state') ?? '';
  const providerError = search?.get('calendar_error') ?? '';
  const started = useRef(false);

  // The provider sent the person back with a code: finish the connect once, then clean the URL.
  useEffect(() => {
    if (!code || !state || !orgSlug || started.current) return;
    started.current = true;
    complete.mutate(
      { state, code },
      { onSettled: () => router.replace(`/${orgSlug}/settings/calendars`) },
    );
  }, [code, state, orgSlug, complete, router]);

  const problem = useMemo(() => {
    if (providerError) return calendarErrorText(providerError);
    if (complete.isError) return calendarError(complete.error);
    return '';
  }, [providerError, complete.isError, complete.error]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title="Calendars"
        subtitle="Put your task due dates and milestones in your own Google or Outlook calendar. Changes in projects follow automatically; changes made in the calendar do not come back."
      />
      {problem && <ErrorBanner message={problem} className="mb-4" />}
      {complete.isPending && (
        <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarCheck className="h-4 w-4" /> Finishing the connection
        </p>
      )}
      {status.isLoading && <PageLoading />}
      {status.isError && <ErrorBanner message="Your calendar connections could not be loaded. Reload to try again." />}
      <div className="space-y-4">
        {(status.data ?? []).map((s) => (
          <ProviderCard key={s.provider} orgSlug={orgSlug} status={s} />
        ))}
      </div>
    </div>
  );
}

export default function CalendarsPage() {
  return (
    <RequirePermission anyOf={PERMS.integrationsView}>
      <Suspense fallback={<PageLoading />}>
        <CalendarsContent />
      </Suspense>
    </RequirePermission>
  );
}
