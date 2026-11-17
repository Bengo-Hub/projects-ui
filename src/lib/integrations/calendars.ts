// Calendar sync (sprint 9), projects-api docs/api.md "Calendars". Pure helpers with no imports, so
// the node tests can load this file directly.

export type CalendarProvider = 'google' | 'microsoft';

export const CALENDAR_PROVIDERS: readonly CalendarProvider[] = ['google', 'microsoft'];

export interface CalendarSettings {
  sync_tasks: boolean;
  sync_milestones: boolean;
  /** Empty means every project of mine. */
  project_ids: string[];
  time_zone: string;
}

export interface CalendarConnection {
  id: string;
  user_id: string;
  provider: CalendarProvider;
  account_email?: string;
  status: 'active' | 'reauth_required';
  settings: CalendarSettings;
  last_synced_at?: string;
  last_error?: string;
  created_at: string;
}

export type NotConfiguredReason = 'not_configured' | 'encryption_unavailable' | 'state_store_unavailable';

export interface ProviderStatus {
  provider: CalendarProvider;
  configured: boolean;
  reason?: NotConfiguredReason;
  connection?: CalendarConnection;
}

export function providerLabel(p: string): string {
  if (p === 'google') return 'Google Calendar';
  if (p === 'microsoft') return 'Microsoft 365 (Outlook)';
  return p;
}

/** Why a provider cannot be connected, in words for the settings page. */
export function reasonText(reason: string | undefined): string {
  switch (reason) {
    case 'encryption_unavailable':
    case 'state_store_unavailable':
      return 'Not available on this server yet. Your administrator has been told what is missing.';
    case 'not_configured':
    default:
      return 'Not set up yet. This calendar can be connected once your provider sign in is configured.';
  }
}

/** The state of one provider card. */
export type CardState = 'not_configured' | 'disconnected' | 'connected' | 'reauth';

export function cardState(s: ProviderStatus): CardState {
  if (s.connection) return s.connection.status === 'reauth_required' ? 'reauth' : 'connected';
  return s.configured ? 'disconnected' : 'not_configured';
}

/** One line on what syncs, for a connected card. */
export function syncSummary(st: CalendarSettings): string {
  const kinds: string[] = [];
  if (st.sync_tasks) kinds.push('due dates of tasks assigned to you');
  if (st.sync_milestones) kinds.push('milestones of projects you own or manage');
  if (kinds.length === 0) return 'Nothing is synced. Turn on tasks or milestones below.';
  const scope = st.project_ids.length === 0 ? 'from all your projects' : `from ${st.project_ids.length} chosen project${st.project_ids.length === 1 ? '' : 's'}`;
  return `Syncs ${kinds.join(' and ')}, ${scope}, as all day events (${st.time_zone}).`;
}

/** The sessionStorage key remembering which organisation started a connect. */
export const CONNECT_ORG_KEY = 'projects:calendar-connect-org';

export interface CallbackParams {
  code: string;
  state: string;
  /** The provider's error (access_denied when the person declined). */
  error: string;
}

/** Reads what the provider sent back to /calendars/callback. */
export function parseCallback(search: string | URLSearchParams): CallbackParams {
  const q = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search;
  return { code: q.get('code') ?? '', state: q.get('state') ?? '', error: q.get('error') ?? '' };
}

/**
 * Where the callback page sends the browser: the organisation's Calendars page carrying the code
 * and state (completed there, signed in), or with the provider's error. Null when no organisation
 * started a connect in this tab.
 */
export function callbackTarget(orgSlug: string | null, p: CallbackParams): string | null {
  if (!orgSlug || !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(orgSlug)) return null;
  const q = new URLSearchParams();
  if (p.error) q.set('calendar_error', p.error);
  else if (p.code && p.state) {
    q.set('code', p.code);
    q.set('state', p.state);
  } else q.set('calendar_error', 'missing_code');
  return `/${orgSlug}/settings/calendars?${q.toString()}`;
}

/** The message for an error code from the API or the provider. */
export function calendarErrorText(code: string | undefined): string {
  switch (code) {
    case 'access_denied':
      return 'You did not allow access, so nothing was connected.';
    case 'state_invalid':
      return 'That sign in expired or was started in another session. Connect again.';
    case 'auth_failed':
      return 'The provider did not accept the sign in. Connect again and allow calendar access.';
    case 'not_configured':
      return 'This calendar is not set up yet.';
    case 'reauth_required':
      return 'The calendar asked to be connected again.';
    case 'missing_code':
      return 'The provider did not send a sign in code. Connect again.';
    default:
      return 'The calendar could not be connected. Try again.';
  }
}

/** Only an https consent page is opened (the API sets the provider endpoints from its config). */
export function isProviderConsentUrl(u: string): boolean {
  try {
    return new URL(u).protocol === 'https:';
  } catch {
    return false;
  }
}
