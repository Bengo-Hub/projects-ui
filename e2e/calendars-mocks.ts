import type { Page } from '@playwright/test';
import { ORG, json } from './qa-mocks';

// Mocks for the sprint 9 Calendars settings page. Add after mockTenantApi: Playwright tries the most
// recently added route first. The consent page is never opened: connect answers a URL the test
// reads, and the callback is driven by visiting /calendars/callback directly.

export const CAL_PERMISSIONS = ['projects.integrations.view'];
export const CAL_PROJECT = '77777777-7777-4777-8777-777777777777';

export interface CalendarState {
  google: { configured: boolean; connection: Record<string, unknown> | null };
  microsoft: { configured: boolean; connection: Record<string, unknown> | null };
  connects: string[];
  completes: { state: string; code: string }[];
  settings: Record<string, unknown>[];
  disconnects: string[];
  /** The code the complete call accepts; anything else is refused as state_invalid. */
  goodCode: string;
}

export function connection(provider: 'google' | 'microsoft', over: Record<string, unknown> = {}) {
  return {
    id: `conn-${provider}`,
    user_id: 'u',
    provider,
    account_email: 'me@example.test',
    status: 'active',
    settings: { sync_tasks: true, sync_milestones: true, project_ids: [], time_zone: 'Africa/Nairobi' },
    created_at: '2026-11-17T08:00:00Z',
    ...over,
  };
}

export function freshCalendars(over: Partial<CalendarState> = {}): CalendarState {
  return {
    google: { configured: true, connection: null },
    microsoft: { configured: false, connection: null },
    connects: [],
    completes: [],
    settings: [],
    disconnects: [],
    goodCode: 'good-code',
    ...over,
  };
}

function statusBody(s: CalendarState) {
  return {
    providers: (['google', 'microsoft'] as const).map((p) => ({
      provider: p,
      configured: s[p].configured,
      ...(s[p].configured ? {} : { reason: 'not_configured' }),
      ...(s[p].connection ? { connection: s[p].connection } : {}),
    })),
  };
}

export async function mockCalendarsApi(page: Page, s: CalendarState) {
  const t = `/api/v1/${ORG}`;
  await page.route(new RegExp(`${t}/projects(\\?.*)?$`), (r) =>
    json(r, {
      data: [{ id: CAL_PROJECT, name: 'Riverside clinic fit-out', status: 'active', currency: 'KES', owner_id: 'o', created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' }],
      total: 1, page: 1, limit: 100, total_pages: 1,
    }),
  );
  await page.route(new RegExp(`${t}/calendars$`), (r) => json(r, statusBody(s)));
  await page.route(new RegExp(`${t}/calendars/(google|microsoft)/connect$`), (r) => {
    const p = r.request().url().includes('/google/') ? 'google' : 'microsoft';
    s.connects.push(p);
    if (!s[p].configured) return json(r, { error: 'this calendar provider is not configured', code: 'not_configured' }, 409);
    // Not an https URL, so the page does not navigate away during the test.
    return json(r, { authorization_url: 'about:blank#consent' });
  });
  await page.route(new RegExp(`${t}/calendars/oauth/complete$`), (r) => {
    const body = r.request().postDataJSON() as { state: string; code: string };
    s.completes.push(body);
    if (body.code !== s.goodCode) return json(r, { error: 'expired', code: 'state_invalid' }, 400);
    s.google.connection = connection('google');
    return json(r, s.google.connection);
  });
  await page.route(new RegExp(`${t}/calendars/(google|microsoft)/settings$`), (r) => {
    const body = r.request().postDataJSON() as Record<string, unknown>;
    s.settings.push(body);
    s.google.connection = connection('google', { settings: body });
    return json(r, s.google.connection);
  });
  await page.route(new RegExp(`${t}/calendars/(google|microsoft)/sync$`), (r) => json(r, { status: 'queued' }, 202));
  await page.route(new RegExp(`${t}/calendars/(google|microsoft)(\\?.*)?$`), (r) => {
    if (r.request().method() !== 'DELETE') return r.fallback();
    s.disconnects.push(r.request().url());
    s.google.connection = null;
    return r.fulfill({ status: 204 });
  });
}
