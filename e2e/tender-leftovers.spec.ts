import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ORG, freshTenant, mockTenantApi, signIn } from './qa-mocks';
import { PROJECT_ID } from './work-mocks';
import { SEC_REVIEW, TENDER_ID, TENDER_MANAGE, freshTenders, mockTendersApi } from './tenders-mocks';
import { STAKEHOLDER_CLIENT, freshLeftovers, mockLeftoversApi, type LeftoverState } from './tender-leftovers-mocks';

// The tender leftovers at phone (390 px) and desktop widths, every API call mocked: evaluations
// with drafts, SWOT and votes; the compiled bid; my sections; the project charter and register.

const PERMISSIONS = [...TENDER_MANAGE, 'projects.projects.change'];

async function setup(
  page: Page,
  context: BrowserContext,
  baseURL: string,
  opts: { tender?: Parameters<typeof freshTenders>[0]; leftovers?: Partial<LeftoverState>; permissions?: string[] } = {},
) {
  const user = await signIn(context, baseURL);
  await mockTenantApi(page, freshTenant({ permissions: opts.permissions ?? PERMISSIONS }), user);
  const tender = freshTenders(opts.tender);
  await mockTendersApi(page, tender);
  const s = freshLeftovers(opts.leftovers);
  await mockLeftoversApi(page, s, tender);
  return { s, tender };
}

const tenderUrl = `/${ORG}/tenders/${TENDER_ID}`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first();
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

test('a committee member saves a draft evaluation with SWOT and a vote, then submits and it locks', async ({ page, context, baseURL }) => {
  const { s } = await setup(page, context, baseURL!);
  await page.goto(`${tenderUrl}/evaluations`);
  await expect(visible(page, 'Mary Member')).toBeVisible();
  await expect(visible(page, 'Vote: Yes')).toBeVisible();

  await button(page, 'Evaluate').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Financial').fill('80');
  await dialog.getByLabel('Technical').fill('60');
  await expect(dialog.getByPlaceholder('Area average: 70')).toBeVisible();
  await dialog.getByLabel('Recommendation').selectOption('pursue');
  await dialog.getByRole('radio', { name: 'Yes' }).check();
  await dialog.getByLabel('Strengths').fill('Local support team\n\nCertified engineers');
  await dialog.getByRole('button', { name: 'Save draft' }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.evaluationPosts[0]).toMatchObject({ draft: true, vote: 'yes', recommendation: 'pursue', area_scores: { financial: 80, technical: 60 } });
  expect((s.evaluationPosts[0].swot as { strengths: string[] }).strengths).toEqual(['Local support team', 'Certified engineers']);
  await expect(visible(page, 'Your draft')).toBeVisible();

  // The draft reopens where it was left, then is submitted and locked.
  await button(page, 'Continue your draft').click();
  await expect(page.getByRole('dialog').getByLabel('Financial')).toHaveValue('80');
  await page.getByRole('dialog').getByRole('button', { name: 'Submit and lock' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(s.evaluationPosts[1]).toMatchObject({ draft: false, vote: 'yes' });
  await expect(visible(page, 'Submitted and locked')).toBeVisible();
  await expect(page.getByRole('button', { name: /Evaluate|Continue your draft/ }).filter({ visible: true })).toHaveCount(0);
  await expect(visible(page, 'Votes yes')).toBeVisible();
});

test('an observer evaluates without a vote; out of range scores are stopped before sending', async ({ page, context, baseURL }) => {
  const { s } = await setup(page, context, baseURL!, { leftovers: { seat: 'observer' } });
  await page.goto(`${tenderUrl}/evaluations`);
  await button(page, 'Evaluate').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Only voting committee members (not observers) cast a vote.')).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(0);
  await dialog.getByLabel('Overall score').fill('120');
  await dialog.getByRole('button', { name: 'Submit and lock' }).click();
  await expect(dialog.getByRole('alert')).toContainText('0 to 100');
  expect(s.evaluationPosts).toHaveLength(0);
  await dialog.getByLabel('Overall score').fill('64');
  await dialog.getByRole('button', { name: 'Submit and lock' }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.evaluationPosts[0]).toMatchObject({ score: 64, vote: '' });
});

test('the approved sections preview and compile into a stored version marked ready', async ({ page, context, baseURL }) => {
  const sections = freshTenders().sections.map((x) => (x.id === SEC_REVIEW ? { ...x, status: 'approved' } : x));
  const { s, tender } = await setup(page, context, baseURL!, { tender: { status: 'preparing', sections } });
  await page.goto(`${tenderUrl}/sections`);
  await expect(visible(page, /1 approved section goes into the PDF; 1 not yet approved is left out/)).toBeVisible();

  await button(page, 'Preview').click();
  await expect.poll(() => s.previews).toBe(1);

  await button(page, 'Compile the bid').click();
  await expect(page.getByTestId('compiled-version').filter({ visible: true })).toContainText('Version 1: TND-2026-0100 bid v1.pdf');
  expect(s.compiles).toEqual([{ ready: false }]);
  expect(tender.documents[0].file_name).toBe('TND-2026-0100 bid v1.pdf');

  await button(page, 'Mark version 1 ready').click();
  await expect(visible(page, 'Version 1 is ready to submit')).toBeVisible();
  expect(s.readyPosts).toEqual([{ ready: true }]);
  await expect(button(page, 'Compile version 2')).toBeVisible();
});

test('my sections lists open work across tenders, filters by role and pages', async ({ page, context, baseURL }) => {
  const { s } = await setup(page, context, baseURL!);
  await page.goto(`/${ORG}/tenders`);
  await page.getByRole('link', { name: 'My sections' }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/${ORG}/tenders/my-sections$`));
  await expect(visible(page, 'Section 1')).toBeVisible();
  await expect(visible(page, 'Section 2')).toBeVisible();
  await expect(visible(page, /^Overdue by \d+ days$/)).toBeVisible();
  expect(s.mySectionQueries.at(-1)).toContain('status=open');

  await page.getByRole('tab', { name: 'Reviewing' }).click();
  await expect(visible(page, 'Section 2')).toBeVisible();
  await expect(page.getByText('Section 1', { exact: true }).filter({ visible: true })).toHaveCount(0);
  expect(s.mySectionQueries.at(-1)).toContain('role=reviewer');

  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByLabel('Hide approved sections').uncheck();
  await expect(visible(page, 'Section 20')).toBeVisible();
  await button(page, 'Show more').click();
  await expect(visible(page, 'Section 23')).toBeVisible();

  await visible(page, 'Section 1').click();
  await expect(page).toHaveURL(new RegExp(`/tenders/${TENDER_ID}/sections$`));
});

test('the charter shows the drafted version, saves the next one and reports a stale edit', async ({ page, context, baseURL }) => {
  const { s } = await setup(page, context, baseURL!, { leftovers: { staleCharter: true } });
  await page.goto(`/${ORG}/projects/${PROJECT_ID}/charter`);
  await expect(visible(page, 'Connect the county hospitals.')).toBeVisible();
  await expect(visible(page, 'Version 1, drafted from tender TND-2026-0100')).toBeVisible();
  await expect(visible(page, 'Network 12 hospitals')).toBeVisible();

  await button(page, 'Edit').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Objectives')).toHaveValue('Network 12 hospitals\nTrain the ICT staff');
  await dialog.getByLabel('Purpose').fill('Connect and support the county hospitals.');
  await dialog.getByLabel('What changed').fill('Support added');
  await dialog.getByRole('button', { name: 'Save new version' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Someone saved a newer version');
  await dialog.getByRole('button', { name: 'Save new version' }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.charterPuts.at(-1)).toMatchObject({ base_version: 1, purpose: 'Connect and support the county hospitals.', objectives: ['Network 12 hospitals', 'Train the ICT staff'], change_note: 'Support added' });
  await expect(visible(page, 'Support added')).toBeVisible();
  await button(page, 'View').click();
  await expect(page.getByRole('dialog').getByText('Connect the county hospitals.')).toBeVisible();
});

test('the stakeholder register adds, edits and removes people', async ({ page, context, baseURL }) => {
  const { s } = await setup(page, context, baseURL!);
  await page.goto(`/${ORG}/projects/${PROJECT_ID}/stakeholders`);
  await expect(visible(page, 'Ministry of Health')).toBeVisible();
  await expect(visible(page, 'Project owner')).toBeVisible();

  await button(page, 'Add stakeholder').click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Kind').selectOption('external');
  await dialog.getByLabel('Name *').fill('County engineer');
  await dialog.getByLabel('Email').fill('engineer@county.example');
  await dialog.getByLabel('Influence').selectOption('high');
  await expect(dialog.getByText('Engagement: Keep satisfied')).toBeVisible();
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.stakeholderPosts[0]).toMatchObject({ name: 'County engineer', kind: 'external', email: 'engineer@county.example', influence: 'high', user_id: '' });
  await expect(visible(page, 'County engineer')).toBeVisible();

  await visible(page, 'Ministry of Health').click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Role').fill('Principal secretary');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  expect(s.stakeholderPuts[0]).toMatchObject({ id: STAKEHOLDER_CLIENT, body: { role: 'Principal secretary' } });

  await button(page, 'Remove County engineer').click();
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => s.stakeholderDeletes.length).toBe(1);
});

test('a viewer reads the charter and register without edit buttons', async ({ page, context, baseURL }) => {
  await setup(page, context, baseURL!, { permissions: ['projects.projects.view', 'projects.tenders.view'] });
  await page.goto(`/${ORG}/projects/${PROJECT_ID}/charter`);
  await expect(visible(page, 'Connect the county hospitals.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' }).filter({ visible: true })).toHaveCount(0);
  await page.goto(`/${ORG}/projects/${PROJECT_ID}/stakeholders`);
  await expect(visible(page, 'Ministry of Health')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add stakeholder' }).filter({ visible: true })).toHaveCount(0);
});
