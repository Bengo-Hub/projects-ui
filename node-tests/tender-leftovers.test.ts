import { test } from 'node:test';
import assert from 'node:assert/strict';

const t = await import('../src/lib/tenders/leftovers.ts');

test('the overall score is the area average when left at 0, as projects-api stores it', () => {
  assert.equal(t.evaluationScore(0, { financial: 80, technical: 60 }), 70);
  assert.equal(t.evaluationScore(0, { financial: 70, technical: 70, risk: 75 }), 71.7);
  assert.equal(t.evaluationScore(55, { financial: 80 }), 55);
  assert.equal(t.evaluationScore(0, {}), 0);
});

test('evaluation checks mirror the API: score and areas 0 to 100, at most 20 SWOT lines of 500 characters', () => {
  assert.equal(t.evaluationError({ score: 50 }), null);
  assert.match(t.evaluationError({ score: 101 }) ?? '', /0 to 100/);
  assert.match(t.evaluationError({ score: 10, area_scores: { risk: -1 } }) ?? '', /risk/);
  assert.match(t.evaluationError({ score: 10, swot: { threats: Array.from({ length: 21 }, () => 'x') } }) ?? '', /Threats/);
  assert.match(t.evaluationError({ score: 10, swot: { strengths: ['x'.repeat(501)] } }) ?? '', /500/);
});

test('a committee seat lets you evaluate; any seat but observer lets you vote', () => {
  const committees = [
    { edges: { members: [{ user_id: 'ana', role: 'chair' }, { user_id: 'ben', role: 'observer' }] } },
    { edges: { members: [{ user_id: 'cy', role: 'member' }, { user_id: 'ben', role: 'Observer' }] } },
  ];
  assert.deepEqual(t.committeeSeat(committees, 'ana'), { seated: true, canVote: true });
  assert.deepEqual(t.committeeSeat(committees, 'ben'), { seated: true, canVote: false });
  assert.deepEqual(t.committeeSeat(committees, 'cy'), { seated: true, canVote: true });
  assert.deepEqual(t.committeeSeat(committees, 'dee'), { seated: false, canVote: false });
  assert.deepEqual(t.committeeSeat(committees, ''), { seated: false, canVote: false });
  assert.deepEqual(t.committeeSeat(undefined, 'ana'), { seated: false, canVote: false });
});

test('evaluations close once the bid is out', () => {
  for (const s of ['draft', 'evaluating', 'preparing', 'no_go']) assert.equal(t.evaluationsOpen(s), true, s);
  for (const s of ['submitted', 'under_review', 'awarded', 'lost', 'cancelled']) assert.equal(t.evaluationsOpen(s), false, s);
});

test('the compiled bid is read from tender metadata only once a version exists', () => {
  assert.equal(t.compiledBidOf(undefined), null);
  assert.equal(t.compiledBidOf({}), null);
  assert.equal(t.compiledBidOf({ compiled_bid: { version: 0 } }), null);
  const c = t.compiledBidOf({ compiled_bid: { version: 2, document_id: 'd', file_name: 'TND bid v2.pdf', ready: true, sections: 3, skipped: 1, compiled_at: '2026-11-17T10:00:00Z' } });
  assert.equal(c?.version, 2);
  assert.equal(c?.ready, true);
});

test('the stakeholder grid: influence and interest decide how to engage', () => {
  assert.equal(t.stakeholderQuadrant('high', 'high'), 'Manage closely');
  assert.equal(t.stakeholderQuadrant('high', 'low'), 'Keep satisfied');
  assert.equal(t.stakeholderQuadrant('medium', 'high'), 'Keep informed');
  assert.equal(t.stakeholderQuadrant('low', 'medium'), 'Monitor');
});

test('the charter form round-trips lists as one line each and checks what the API refuses', () => {
  const form = t.charterForm({
    version: 3, purpose: 'Why', objectives: ['One', 'Two'], scope: 'All roads', out_of_scope: '', deliverables: ['Report'],
    assumptions: [], constraints: [], success_criteria: [], sponsor: 'County', source: 'manual', updated_at: '2026-11-17T10:00:00Z',
  });
  assert.equal(form.base_version, 3);
  assert.equal(form.objectives, 'One\nTwo');
  const input = t.charterInput({ ...form, objectives: 'One\n\n  Two  \n', change_note: ' tidy ' });
  assert.deepEqual(input.objectives, ['One', 'Two']);
  assert.equal(input.change_note, 'tidy');
  assert.equal(t.charterError(input), null);
  assert.equal(t.charterForm(null).base_version, 0);
  assert.match(t.charterError(t.charterInput(t.charterForm(null))) ?? '', /purpose/);
  const long = t.charterInput({ ...form, deliverables: Array.from({ length: 51 }, (_, i) => `d${i}`).join('\n') });
  assert.match(t.charterError(long) ?? '', /50/);
});

test('due labels count whole days from today', () => {
  const now = new Date('2026-11-17T15:00:00Z');
  assert.equal(t.dueLabel(null, now), '');
  assert.equal(t.dueLabel('2026-11-17', now), 'Due today');
  assert.equal(t.dueLabel('2026-11-18T00:00:00Z', now), 'Due tomorrow');
  assert.equal(t.dueLabel('2026-11-20', now), 'Due in 3 days');
  assert.equal(t.dueLabel('2026-11-16', now), 'Overdue by 1 day');
  assert.equal(t.dueLabel('2026-11-10', now), 'Overdue by 7 days');
});
