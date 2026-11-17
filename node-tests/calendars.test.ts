import { test } from 'node:test';
import assert from 'node:assert/strict';

const cal = await import('../src/lib/integrations/calendars.ts');

const settings = { sync_tasks: true, sync_milestones: true, project_ids: [] as string[], time_zone: 'Africa/Nairobi' };

test('a provider card follows configuration and the connection status', () => {
  assert.equal(cal.cardState({ provider: 'google', configured: false, reason: 'not_configured' }), 'not_configured');
  assert.equal(cal.cardState({ provider: 'google', configured: true }), 'disconnected');
  const conn = { id: 'c', user_id: 'u', provider: 'google' as const, status: 'active' as const, settings, created_at: '' };
  assert.equal(cal.cardState({ provider: 'google', configured: true, connection: conn }), 'connected');
  assert.equal(cal.cardState({ provider: 'google', configured: true, connection: { ...conn, status: 'reauth_required' } }), 'reauth');
  // A connection made before the provider was switched off still shows.
  assert.equal(cal.cardState({ provider: 'google', configured: false, connection: conn }), 'connected');
});

test('the sync summary names what syncs and from where', () => {
  assert.equal(
    cal.syncSummary(settings),
    'Syncs due dates of tasks assigned to you and milestones of projects you own or manage, from all your projects, as all day events (Africa/Nairobi).',
  );
  assert.match(cal.syncSummary({ ...settings, sync_milestones: false, project_ids: ['p1'] }), /^Syncs due dates of tasks assigned to you, from 1 chosen project,/);
  assert.equal(cal.syncSummary({ ...settings, sync_tasks: false, sync_milestones: false }), 'Nothing is synced. Turn on tasks or milestones below.');
});

test('the callback forwards the code and state, or the error, to the organisation page', () => {
  const p = cal.parseCallback('?code=abc&state=xyz');
  assert.deepEqual(p, { code: 'abc', state: 'xyz', error: '' });
  assert.equal(cal.callbackTarget('acme', p), '/acme/settings/calendars?code=abc&state=xyz');
  assert.equal(cal.callbackTarget('acme', cal.parseCallback('error=access_denied&state=xyz')), '/acme/settings/calendars?calendar_error=access_denied');
  assert.equal(cal.callbackTarget('acme', cal.parseCallback('')), '/acme/settings/calendars?calendar_error=missing_code');
  // No organisation, or one that is not a slug, goes nowhere.
  assert.equal(cal.callbackTarget(null, p), null);
  assert.equal(cal.callbackTarget('//evil.example', p), null);
  assert.equal(cal.callbackTarget('acme/../x', p), null);
});

test('error codes become plain words and only https consent pages open', () => {
  assert.equal(cal.calendarErrorText('state_invalid'), 'That sign in expired or was started in another session. Connect again.');
  assert.equal(cal.calendarErrorText(undefined), 'The calendar could not be connected. Try again.');
  assert.equal(cal.isProviderConsentUrl('https://accounts.google.com/o/oauth2/v2/auth?x=1'), true);
  assert.equal(cal.isProviderConsentUrl('javascript:alert(1)'), false);
  assert.equal(cal.isProviderConsentUrl('http://example.test'), false);
  assert.equal(cal.providerLabel('microsoft'), 'Microsoft 365 (Outlook)');
});
