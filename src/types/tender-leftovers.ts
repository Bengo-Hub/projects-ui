/**
 * Types for the tender leftovers after sprints 1 and 2: evaluation drafts, votes and SWOT, the
 * caller's sections across tenders, the compiled bid, and the project charter and stakeholder
 * register. Kept apart from types/index.ts so the shared file stays small.
 */
import type { TenderDocument, TenderEvaluation, TenderEvaluationSummary, TenderSection } from '@/types';

export type EvaluationArea = 'financial' | 'technical' | 'resource' | 'risk';
export type EvaluationVote = 'yes' | 'no' | 'abstain';
export type EvaluationRecommendation = 'pursue' | 'drop' | 'conditional';

export interface Swot {
  strengths?: string[];
  weaknesses?: string[];
  opportunities?: string[];
  threats?: string[];
}

/** An evaluation as the list answers it: submitted ones, and the caller's own drafts. */
export interface EvaluationDetail extends TenderEvaluation {
  status: 'draft' | 'submitted';
  vote?: EvaluationVote | '';
  submitted_at?: string | null;
  evaluator_name?: string;
  metadata?: {
    recommendation?: EvaluationRecommendation;
    area_scores?: Partial<Record<EvaluationArea, number>>;
    swot?: Swot;
  } | null;
}

export interface EvaluationSummaryDetail extends TenderEvaluationSummary {
  votes?: Record<EvaluationVote, number>;
  recommendations?: Record<EvaluationRecommendation, number>;
  area_averages?: Partial<Record<EvaluationArea, number>>;
  evaluators: {
    evaluator_id: string;
    name: string;
    score: number;
    vote?: EvaluationVote;
    recommendation?: EvaluationRecommendation;
    evaluated_at: string;
  }[];
}

export interface EvaluationInput {
  score: number;
  notes?: string;
  criteria?: string;
  draft?: boolean;
  vote?: EvaluationVote | '';
  recommendation?: EvaluationRecommendation | '';
  area_scores?: Partial<Record<EvaluationArea, number>>;
  swot?: Swot;
}

/** One of the caller's sections in any tender. */
export interface MySection extends TenderSection {
  role: 'assignee' | 'reviewer';
  tender_number: string;
  tender_title: string;
  tender_status: string;
  tender_deadline?: string | null;
}

export interface CompiledBidVersion {
  version: number;
  document_id: string;
  file_name: string;
  compiled_at: string;
}

/** tender.metadata.compiled_bid */
export interface CompiledBid extends CompiledBidVersion {
  sections: number;
  skipped: number;
  ready: boolean;
  compiled_by?: string;
  versions?: CompiledBidVersion[];
}

export interface CompileResult {
  document: TenderDocument;
  compiled_bid: CompiledBid;
}

export interface Charter {
  version: number;
  purpose: string;
  objectives: string[];
  scope: string;
  out_of_scope: string;
  deliverables: string[];
  assumptions: string[];
  constraints: string[];
  success_criteria: string[];
  sponsor: string;
  change_note?: string;
  source: 'tender' | 'manual';
  tender_id?: string;
  tender_number?: string;
  updated_by?: string;
  updated_at: string;
}

export interface CharterVersion {
  version: number;
  updated_by?: string;
  updated_by_name?: string;
  updated_at: string;
  change_note?: string;
  source: 'tender' | 'manual';
}

export interface CharterView {
  charter: Charter | null;
  history: CharterVersion[];
}

export type CharterInput = Omit<Charter, 'version' | 'source' | 'tender_id' | 'tender_number' | 'updated_by' | 'updated_at'> & {
  base_version: number;
};

export type StakeholderKind = 'internal' | 'client' | 'external';
export type Level = 'low' | 'medium' | 'high';

export interface Stakeholder {
  id: string;
  name: string;
  kind: StakeholderKind;
  user_id?: string;
  crm_contact_id?: string;
  organisation?: string;
  role?: string;
  email?: string;
  phone?: string;
  influence: Level;
  interest: Level;
  notes?: string;
  source: 'tender' | 'manual';
  created_at: string;
  updated_at: string;
}

export type StakeholderInput = Partial<Omit<Stakeholder, 'id' | 'source' | 'created_at' | 'updated_at'>>;

export interface StakeholderPage {
  data: Stakeholder[];
  total: number;
  limit: number;
  page: number;
  hasMore: boolean;
  by_kind: Record<StakeholderKind, number>;
}
