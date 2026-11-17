import type { Page } from '@playwright/test';
import { ORG, json } from './qa-mocks';
import { ME, MEMBER, PROJECT_ID } from './work-mocks';
import { COMMITTEE_ID, TENDER_ID, type TenderState } from './tenders-mocks';

// Mocks for the tender leftovers: evaluations with drafts, SWOT and votes, the compiled bid, the
// caller's sections across tenders, and the project charter and stakeholder register. Add after
// mockTendersApi: Playwright tries the most recently added route first.

type Row = Record<string, unknown>;

export const STAKEHOLDER_CLIENT = 'abcdef01-0000-4000-8000-000000000001';
export const STAKEHOLDER_OWNER = 'abcdef01-0000-4000-8000-000000000002';

export interface LeftoverState {
  evaluations: Row[];
  evaluationPosts: Row[];
  compiles: Row[];
  readyPosts: Row[];
  previews: number;
  mySectionQueries: string[];
  charter: Row | null;
  history: Row[];
  charterPuts: Row[];
  /** The next charter PUT answers 409 charter_version_conflict. */
  staleCharter: boolean;
  stakeholders: Row[];
  stakeholderPosts: Row[];
  stakeholderPuts: { id: string; body: Row }[];
  stakeholderDeletes: string[];
  /** Your seat on the committee: chair and member vote, observer does not, '' is no seat. */
  seat: 'chair' | 'member' | 'observer' | '';
}

export function freshLeftovers(over: Partial<LeftoverState> = {}): LeftoverState {
  const charter = {
    version: 1,
    purpose: 'Connect the county hospitals.',
    objectives: ['Network 12 hospitals', 'Train the ICT staff'],
    scope: 'The work Ministry of Health awarded under tender TND-2026-0100, as set out in the bid.',
    out_of_scope: '',
    deliverables: ['Technical proposal', 'Financial proposal'],
    assumptions: [],
    constraints: ['Contract ends on 2027-06-30'],
    success_criteria: ['The client accepts every deliverable'],
    sponsor: '',
    change_note: 'Drafted from tender TND-2026-0100',
    source: 'tender',
    tender_id: TENDER_ID,
    tender_number: 'TND-2026-0100',
    updated_by: ME,
    updated_at: '2026-11-17T09:00:00Z',
  };
  return {
    evaluations: [
      {
        id: 'e0000001-0000-4000-8000-000000000001', tender_id: TENDER_ID, tenant_id: 't', evaluator_id: MEMBER, evaluator_name: 'Mary Member',
        score: 78, status: 'submitted', vote: 'yes', evaluated_at: '2026-11-10T08:00:00Z', submitted_at: '2026-11-10T08:00:00Z',
        metadata: { recommendation: 'pursue', area_scores: { financial: 80, technical: 76 }, swot: { strengths: ['Local support team'], threats: ['Tight deadline'] } },
      },
    ],
    evaluationPosts: [],
    compiles: [],
    readyPosts: [],
    previews: 0,
    mySectionQueries: [],
    charter,
    history: [{ version: 1, updated_by: ME, updated_by_name: 'Owner', updated_at: charter.updated_at, change_note: charter.change_note, source: 'tender' }],
    charterPuts: [],
    staleCharter: false,
    stakeholders: [
      { id: STAKEHOLDER_CLIENT, name: 'Ministry of Health', kind: 'client', organisation: 'Ministry of Health', role: 'Client', influence: 'high', interest: 'high', source: 'tender', created_at: '2026-11-17T09:00:00Z', updated_at: '2026-11-17T09:00:00Z' },
      { id: STAKEHOLDER_OWNER, name: 'Owner', kind: 'internal', user_id: ME, role: 'Project owner', influence: 'high', interest: 'high', source: 'tender', created_at: '2026-11-17T09:00:00Z', updated_at: '2026-11-17T09:00:00Z' },
    ],
    stakeholderPosts: [],
    stakeholderPuts: [],
    stakeholderDeletes: [],
    seat: 'member',
    ...over,
  };
}

function evaluationSummary(rows: Row[]) {
  const done = rows.filter((r) => r.status === 'submitted');
  const votes = { yes: 0, no: 0, abstain: 0 } as Record<string, number>;
  const recs = { pursue: 0, drop: 0, conditional: 0 } as Record<string, number>;
  for (const r of done) {
    if (r.vote) votes[r.vote as string]++;
    const rec = (r.metadata as Row | undefined)?.recommendation as string | undefined;
    if (rec) recs[rec]++;
  }
  const avg = done.length ? Math.round((done.reduce((a, r) => a + (r.score as number), 0) / done.length) * 10) / 10 : 0;
  return {
    count: done.length, average_score: avg, min_score: 0, max_score: 0, evaluators: [], default_criteria: [], criteria_note: '', default_threshold: 65,
    votes, recommendations: recs, area_averages: { financial: 80, technical: 76 },
  };
}

function mySection(i: number, role: 'assignee' | 'reviewer', status: string, due: string | null): Row {
  return {
    id: `fffffff2-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`, tender_id: TENDER_ID, title: `Section ${i}`, position: i, status,
    assignee_id: role === 'assignee' ? ME : MEMBER, assignee_name: role === 'assignee' ? 'Owner' : 'Mary Member',
    reviewer_id: role === 'reviewer' ? ME : MEMBER, reviewer_name: role === 'reviewer' ? 'Owner' : 'Mary Member',
    due_date: due, role, tender_number: 'TND-2026-0100', tender_title: 'Hospital ICT network', tender_status: 'preparing',
    created_at: '2026-11-02T08:00:00Z', updated_at: '2026-11-02T08:00:00Z',
  };
}

export async function mockLeftoversApi(page: Page, s: LeftoverState, tender: TenderState) {
  const b = `/api/v1/${ORG}`;
  const t = `${b}/tenders/${TENDER_ID}`;
  const p = `${b}/projects/${PROJECT_ID}`;

  await page.route(new RegExp(`${b}/tenders/my-sections(\\?.*)?$`), (r) => {
    const url = new URL(r.request().url());
    s.mySectionQueries.push(url.search);
    const all = [
      mySection(1, 'assignee', 'in_progress', '2026-11-01'),
      mySection(2, 'reviewer', 'in_review', null),
      ...Array.from({ length: 21 }, (_, i) => mySection(i + 3, 'assignee', 'approved', '2026-12-01')),
    ];
    let rows = all;
    const role = url.searchParams.get('role');
    if (role) rows = rows.filter((x) => x.role === role);
    if (url.searchParams.get('status') === 'open') rows = rows.filter((x) => x.status !== 'approved');
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const pageNo = Number(url.searchParams.get('page') ?? 1);
    const data = rows.slice((pageNo - 1) * limit, pageNo * limit);
    return json(r, { data, total: rows.length, limit, page: pageNo, hasMore: pageNo * limit < rows.length });
  });

  await page.route(new RegExp(`${t}/committees$`), (r) => {
    const members: Row[] = [{ id: 'm1', committee_id: COMMITTEE_ID, user_id: MEMBER, role: 'chair', user_name: 'Mary Member' }];
    if (s.seat) members.push({ id: 'm2', committee_id: COMMITTEE_ID, user_id: ME, role: s.seat, user_name: 'Owner' });
    return json(r, { data: [{ id: COMMITTEE_ID, tender_id: TENDER_ID, tenant_id: 't', name: 'Bid panel', created_at: '2026-11-01T08:00:00Z', edges: { members } }] });
  });
  await page.route(new RegExp(`${t}/evaluations$`), (r) => {
    if (r.request().method() === 'POST') {
      const body = r.request().postDataJSON() as Row;
      s.evaluationPosts.push(body);
      const mineIdx = s.evaluations.findIndex((e) => e.evaluator_id === ME);
      if (mineIdx >= 0 && s.evaluations[mineIdx].status === 'submitted') {
        return json(r, { error: 'you have submitted your evaluation of this tender; it is locked', code: 'evaluation_submitted' }, 409);
      }
      const areas = (body.area_scores ?? {}) as Record<string, number>;
      const vals = Object.values(areas);
      const score = (body.score as number) || (vals.length ? Math.round((vals.reduce((a, v) => a + v, 0) / vals.length) * 10) / 10 : 0);
      const row: Row = {
        id: 'e0000001-0000-4000-8000-000000000099', tender_id: TENDER_ID, tenant_id: 't', evaluator_id: ME, evaluator_name: 'Owner', score,
        status: body.draft ? 'draft' : 'submitted', vote: body.vote || '', evaluated_at: '2026-11-17T08:00:00Z',
        submitted_at: body.draft ? null : '2026-11-17T08:00:00Z', notes: body.notes,
        metadata: { recommendation: body.recommendation || undefined, area_scores: areas, swot: body.swot },
      };
      if (mineIdx >= 0) s.evaluations[mineIdx] = row;
      else s.evaluations.unshift(row);
      return json(r, row, 201);
    }
    return json(r, { data: s.evaluations });
  });
  await page.route(new RegExp(`${t}/evaluation-summary$`), (r) => json(r, evaluationSummary(s.evaluations)));

  await page.route(new RegExp(`${t}/bid/preview\\.pdf$`), (r) => {
    s.previews++;
    return r.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%mock\n' });
  });
  await page.route(new RegExp(`${t}/bid/compile$`), (r) => {
    const body = r.request().postDataJSON() as Row;
    s.compiles.push(body);
    const meta = tender.tender.metadata as Row;
    const prev = (meta.compiled_bid as Row | undefined) ?? { version: 0, versions: [] };
    const version = (prev.version as number) + 1;
    const doc = { id: `d0000001-0000-4000-8000-00000000000${version}`, tender_id: TENDER_ID, file_url: `projects/t/attachments/tenders/x/v${version}.pdf`, file_name: `TND-2026-0100 bid v${version}.pdf`, mime_type: 'application/pdf', uploaded_by: ME, uploaded_at: '2026-11-17T10:00:00Z', url: 'https://storage.example.test/v.pdf', stored: true };
    const entry = { version, document_id: doc.id, file_name: doc.file_name, compiled_at: '2026-11-17T10:00:00Z' };
    meta.compiled_bid = { ...entry, sections: 1, skipped: 1, ready: !!body.ready, compiled_by: ME, versions: [...((prev.versions as Row[]) ?? []), entry] };
    tender.documents.unshift(doc);
    return json(r, { document: doc, compiled_bid: meta.compiled_bid, tender: tender.tender }, 201);
  });
  await page.route(new RegExp(`${t}/bid/ready$`), (r) => {
    const body = r.request().postDataJSON() as Row;
    s.readyPosts.push(body);
    const meta = tender.tender.metadata as Row;
    meta.compiled_bid = { ...(meta.compiled_bid as Row), ready: body.ready };
    return json(r, tender.tender);
  });

  await page.route(new RegExp(`${p}/charter$`), (r) => {
    if (r.request().method() === 'PUT') {
      const body = r.request().postDataJSON() as Row;
      s.charterPuts.push(body);
      if (s.staleCharter) {
        s.staleCharter = false;
        return json(r, { error: 'the charter changed since you opened it (now version 2)', code: 'charter_version_conflict' }, 409);
      }
      const version = ((s.charter?.version as number) ?? 0) + 1;
      const { base_version: _base, ...fields } = body;
      void _base;
      s.charter = { ...s.charter, ...fields, version, source: 'manual', updated_by: ME, updated_at: '2026-11-17T11:00:00Z' };
      s.history.unshift({ version, updated_by: ME, updated_by_name: 'Owner', updated_at: '2026-11-17T11:00:00Z', change_note: body.change_note, source: 'manual' });
      return json(r, s.charter);
    }
    return json(r, { charter: s.charter, history: s.history });
  });
  await page.route(new RegExp(`${p}/charter/versions/\\d+$`), (r) => json(r, { ...freshLeftovers().charter, version: 1 }));

  await page.route(new RegExp(`${p}/stakeholders(\\?.*)?$`), (r) => {
    if (r.request().method() === 'POST') {
      const body = r.request().postDataJSON() as Row;
      s.stakeholderPosts.push(body);
      const row = { id: `abcdef01-0000-4000-8000-0000000000${10 + s.stakeholderPosts.length}`, source: 'manual', created_at: '2026-11-17T11:00:00Z', updated_at: '2026-11-17T11:00:00Z', influence: 'medium', interest: 'medium', ...body };
      s.stakeholders.push(row);
      return json(r, row, 201);
    }
    const kind = new URL(r.request().url()).searchParams.get('kind');
    const data = kind ? s.stakeholders.filter((x) => x.kind === kind) : s.stakeholders;
    const by = { internal: 0, client: 0, external: 0 } as Record<string, number>;
    for (const x of s.stakeholders) by[x.kind as string]++;
    return json(r, { data, total: data.length, limit: 300, page: 1, hasMore: false, by_kind: by });
  });
  await page.route(new RegExp(`${p}/stakeholders/[^/?]+$`), (r) => {
    const id = r.request().url().split('/').pop()!;
    if (r.request().method() === 'DELETE') {
      s.stakeholderDeletes.push(id);
      s.stakeholders = s.stakeholders.filter((x) => x.id !== id);
      return r.fulfill({ status: 204 });
    }
    const body = r.request().postDataJSON() as Row;
    s.stakeholderPuts.push({ id, body });
    const row = s.stakeholders.find((x) => x.id === id)!;
    Object.assign(row, body);
    return json(r, row);
  });
}
