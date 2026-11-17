// Rules the tender leftover screens share: evaluations with area scores, SWOT and votes, the
// compiled bid, the caller's sections, and the project charter and stakeholder register. They
// mirror projects-api (tenders/evaluations.go, compile.go, mysections.go, kickoff/*.go) so a form
// says what the API would refuse before it is sent. No React, no aliases and only type imports,
// so node-tests can load this file directly.
import type {
  Charter,
  CharterInput,
  CompiledBid,
  EvaluationArea,
  EvaluationInput,
  EvaluationRecommendation,
  EvaluationVote,
  Level,
  Swot,
} from '../../types/tender-leftovers';

export const EVALUATION_AREAS: EvaluationArea[] = ['financial', 'technical', 'resource', 'risk'];
export const AREA_LABEL: Record<EvaluationArea, string> = {
  financial: 'Financial',
  technical: 'Technical',
  resource: 'Resources',
  risk: 'Risk (100 is low risk)',
};
export const VOTES: EvaluationVote[] = ['yes', 'no', 'abstain'];
export const VOTE_LABEL: Record<EvaluationVote, string> = { yes: 'Yes', no: 'No', abstain: 'Abstain' };
export const RECOMMENDATIONS: EvaluationRecommendation[] = ['pursue', 'conditional', 'drop'];
export const RECOMMENDATION_LABEL: Record<EvaluationRecommendation, string> = {
  pursue: 'Pursue',
  conditional: 'Pursue with conditions',
  drop: 'Drop',
};
export const SWOT_KEYS: (keyof Swot)[] = ['strengths', 'weaknesses', 'opportunities', 'threats'];
export const SWOT_LABEL: Record<keyof Swot, string> = {
  strengths: 'Strengths',
  weaknesses: 'Weaknesses',
  opportunities: 'Opportunities',
  threats: 'Threats',
};

export const MAX_SCORE = 100;
const MAX_SWOT_ITEMS = 20;
const MAX_SWOT_ITEM = 500;

/** One line per item; blank lines dropped. */
export function linesToList(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export function listToLines(list: readonly string[] | undefined | null): string {
  return (list ?? []).join('\n');
}

/** The overall score as projects-api stores it: the given score, or the area average (one decimal) when it is 0. */
export function evaluationScore(score: number, areas: Partial<Record<EvaluationArea, number>>): number {
  const given = Object.values(areas).filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (score === 0 && given.length > 0) {
    return Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10;
  }
  return score;
}

/** What the API would refuse in an evaluation, or null. */
export function evaluationError(input: EvaluationInput): string | null {
  const inRange = (v: number) => !Number.isNaN(v) && v >= 0 && v <= MAX_SCORE;
  if (!inRange(input.score)) return `The score runs from 0 to ${MAX_SCORE}.`;
  for (const [area, v] of Object.entries(input.area_scores ?? {})) {
    if (!EVALUATION_AREAS.includes(area as EvaluationArea)) return 'Unknown area.';
    if (typeof v === 'number' && !inRange(v)) return `The ${area} score runs from 0 to ${MAX_SCORE}.`;
  }
  for (const key of SWOT_KEYS) {
    const items = input.swot?.[key] ?? [];
    if (items.length > MAX_SWOT_ITEMS) return `${SWOT_LABEL[key]} has at most ${MAX_SWOT_ITEMS} lines.`;
    if (items.some((i) => i.length > MAX_SWOT_ITEM)) return `Each ${SWOT_LABEL[key].toLowerCase()} line is at most ${MAX_SWOT_ITEM} characters.`;
  }
  return null;
}

interface CommitteeLike {
  edges?: { members?: { user_id: string; role?: string }[] };
}

/** The caller's place on the tender's committees: any seat lets them evaluate, any seat but observer lets them vote. */
export function committeeSeat(committees: readonly CommitteeLike[] | undefined, me: string): { seated: boolean; canVote: boolean } {
  let seated = false;
  let canVote = false;
  for (const c of committees ?? []) {
    for (const m of c.edges?.members ?? []) {
      if (!me || m.user_id !== me) continue;
      seated = true;
      if ((m.role ?? 'member').toLowerCase() !== 'observer') canVote = true;
    }
  }
  return { seated, canVote };
}

/** Evaluations stay open until the bid goes out (projects-api CanDecide). */
export function evaluationsOpen(status: string): boolean {
  return ['draft', 'evaluating', 'preparing', 'no_go'].includes(status);
}

/** tender.metadata.compiled_bid, or null before the first compile. */
export function compiledBidOf(metadata: Record<string, unknown> | null | undefined): CompiledBid | null {
  const raw = metadata?.compiled_bid;
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as CompiledBid;
  return typeof c.version === 'number' && c.version > 0 ? c : null;
}

/** Where a stakeholder sits on the influence and interest grid. */
export function stakeholderQuadrant(influence: Level, interest: Level): 'Manage closely' | 'Keep satisfied' | 'Keep informed' | 'Monitor' {
  const hiInfluence = influence === 'high';
  const hiInterest = interest === 'high';
  if (hiInfluence && hiInterest) return 'Manage closely';
  if (hiInfluence) return 'Keep satisfied';
  if (hiInterest) return 'Keep informed';
  return 'Monitor';
}

/** The charter form: text areas hold one list item per line. */
export interface CharterForm {
  base_version: number;
  purpose: string;
  objectives: string;
  scope: string;
  out_of_scope: string;
  deliverables: string;
  assumptions: string;
  constraints: string;
  success_criteria: string;
  sponsor: string;
  change_note: string;
}

export function charterForm(c: Charter | null): CharterForm {
  return {
    base_version: c?.version ?? 0,
    purpose: c?.purpose ?? '',
    objectives: listToLines(c?.objectives),
    scope: c?.scope ?? '',
    out_of_scope: c?.out_of_scope ?? '',
    deliverables: listToLines(c?.deliverables),
    assumptions: listToLines(c?.assumptions),
    constraints: listToLines(c?.constraints),
    success_criteria: listToLines(c?.success_criteria),
    sponsor: c?.sponsor ?? '',
    change_note: '',
  };
}

export function charterInput(f: CharterForm): CharterInput {
  return {
    base_version: f.base_version,
    purpose: f.purpose.trim(),
    objectives: linesToList(f.objectives),
    scope: f.scope.trim(),
    out_of_scope: f.out_of_scope.trim(),
    deliverables: linesToList(f.deliverables),
    assumptions: linesToList(f.assumptions),
    constraints: linesToList(f.constraints),
    success_criteria: linesToList(f.success_criteria),
    sponsor: f.sponsor.trim(),
    change_note: f.change_note.trim(),
  };
}

/** What the API would refuse in a charter, or null. */
export function charterError(input: CharterInput): string | null {
  if (!input.purpose && input.objectives.length === 0 && !input.scope) return 'Give at least a purpose, an objective or the scope.';
  const lists: [string, string[]][] = [
    ['objectives', input.objectives],
    ['deliverables', input.deliverables],
    ['assumptions', input.assumptions],
    ['constraints', input.constraints],
    ['success criteria', input.success_criteria],
  ];
  for (const [name, list] of lists) {
    if (list.length > 50) return `The ${name} hold at most 50 lines.`;
    if (list.some((l) => l.length > 1000)) return `Each line of the ${name} is at most 1000 characters.`;
  }
  return null;
}

/** A due date relative to today: overdue, today, or in so many days ("" without a date). */
export function dueLabel(due: string | null | undefined, now: Date = new Date()): string {
  if (!due) return '';
  const d = new Date(due.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((d.getTime() - today) / 86_400_000);
  if (days < 0) return days === -1 ? 'Overdue by 1 day' : `Overdue by ${-days} days`;
  if (days === 0) return 'Due today';
  return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
}
