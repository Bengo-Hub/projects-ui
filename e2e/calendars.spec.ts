import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ORG, freshTenant, mockTenantApi, signIn } from './qa-mocks';
import { CAL_PERMISSIONS, CAL_PROJECT, connection, freshCalendars, mockCalendarsApi, type CalendarState } from './calendars-mocks';

// Sprint 9 Calendars settings at phone (390 px) and desktop widths, every API call mocked.

async function setup(page: Page, context: BrowserContext, baseURL: string, s: CalendarState) {
  const tenant = freshTenant({ permissions: CAL_PERMISSIONS });
  const user = await signIn(context, baseURL);
  await mockTenantApi(page, tenant, user);
  await mockCalendarsApi(page, s);
}

test('a provider that is not set up says so and offers no connect button', async ({ page, context, baseURL }) => {
  const s = freshCalendars();
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars`);
  const ms = page.getByTestId('calendar-microsoft');
  await expect(ms).toContainText('Not set up yet');
  await expect(ms.getByRole('button', { name: 'Connect' })).toHaveCount(0);
  await expect(page.getByTestId('calendar-google').getByRole('button', { name: 'Connect' })).toBeVisible();
  // Nothing on the page scrolls sideways at phone width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('connect asks the API for the consent page and remembers the organisation for the callback', async ({ page, context, baseURL }) => {
  const s = freshCalendars();
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars`);
  await page.getByTestId('calendar-google').getByRole('button', { name: 'Connect' }).click();
  await expect.poll(() => s.connects).toEqual(['google']);
  expect(await page.evaluate(() => sessionStorage.getItem('projects:calendar-connect-org'))).toBe(ORG);
});

test('the callback hands the code to the organisation page, which completes once and shows the connection', async ({ page, context, baseURL }) => {
  const s = freshCalendars();
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars`);
  await page.evaluate((org) => sessionStorage.setItem('projects:calendar-connect-org', org), ORG);
  await page.goto('/calendars/callback?code=good-code&state=s1');
  await expect(page).toHaveURL(new RegExp(`/${ORG}/settings/calendars$`));
  await expect(page.getByTestId('calendar-google')).toContainText('Connected');
  await expect(page.getByTestId('calendar-google')).toContainText('me@example.test');
  expect(s.completes).toEqual([{ state: 's1', code: 'good-code' }]);
});

test('a refused or declined sign in shows why and connects nothing', async ({ page, context, baseURL }) => {
  const s = freshCalendars();
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars?code=bad&state=s2`);
  await expect(page.getByText('That sign in expired or was started in another session. Connect again.')).toBeVisible();
  await page.goto(`/${ORG}/settings/calendars?calendar_error=access_denied`);
  await expect(page.getByText('You did not allow access, so nothing was connected.')).toBeVisible();
  expect(s.google.connection).toBeNull();
});

test('settings save the chosen projects and kinds, and disconnect can keep the events', async ({ page, context, baseURL }) => {
  const s = freshCalendars({ google: { configured: true, connection: connection('google') } });
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars`);
  const card = page.getByTestId('calendar-google');
  await expect(card).toContainText('Syncs due dates of tasks assigned to you and milestones of projects you own or manage');
  await card.getByLabel('Milestones of projects I own or manage').uncheck();
  await card.getByLabel('Riverside clinic fit-out').check();
  await card.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => s.settings.length).toBe(1);
  expect(s.settings[0]).toMatchObject({ sync_tasks: true, sync_milestones: false, project_ids: [CAL_PROJECT] });

  await card.getByRole('button', { name: 'Disconnect' }).click();
  await card.getByLabel('Keep the events already in my calendar').check();
  await card.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect.poll(() => s.disconnects.length).toBe(1);
  expect(s.disconnects[0]).toContain('remove_events=false');
  await expect(card.getByRole('button', { name: 'Connect' })).toBeVisible();
});

test('a connection that needs reauthorisation offers to connect again', async ({ page, context, baseURL }) => {
  const s = freshCalendars({ google: { configured: true, connection: connection('google', { status: 'reauth_required' }) } });
  await setup(page, context, baseURL!, s);
  await page.goto(`/${ORG}/settings/calendars`);
  await expect(page.getByTestId('calendar-google').getByRole('button', { name: 'Connect again' })).toBeVisible();
});
