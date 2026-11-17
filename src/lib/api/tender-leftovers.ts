import { apiClient } from './client';
import type { ListResponse, PaginatedResponse, Tender } from '@/types';
import type {
  Charter,
  CharterInput,
  CharterView,
  CompileResult,
  EvaluationDetail,
  EvaluationInput,
  EvaluationSummaryDetail,
  MySection,
  Stakeholder,
  StakeholderInput,
  StakeholderKind,
  StakeholderPage,
} from '@/types/tender-leftovers';

const enc = encodeURIComponent;
const tenders = (orgSlug: string) => `/api/v1/${enc(orgSlug)}/tenders`;
const project = (orgSlug: string, projectId: string) => `/api/v1/${enc(orgSlug)}/projects/${enc(projectId)}`;

export interface MySectionsParams {
  role?: 'assignee' | 'reviewer';
  /** "open" (not approved yet) or one section status. */
  status?: string;
  page?: number;
  limit?: number;
}

/** The tender leftovers after sprints 1 and 2 (see projects-api docs/api.md, "Tenders"). */
export const tenderLeftoversApi = {
  mySections: (orgSlug: string, params: MySectionsParams) =>
    apiClient.get<PaginatedResponse<MySection>>(`${tenders(orgSlug)}/my-sections`, params as Record<string, unknown>),

  listEvaluations: (orgSlug: string, tenderId: string) =>
    apiClient.get<ListResponse<EvaluationDetail>>(`${tenders(orgSlug)}/${enc(tenderId)}/evaluations`),
  saveEvaluation: (orgSlug: string, tenderId: string, body: EvaluationInput) =>
    apiClient.post<EvaluationDetail>(`${tenders(orgSlug)}/${enc(tenderId)}/evaluations`, body),
  evaluationSummary: (orgSlug: string, tenderId: string) =>
    apiClient.get<EvaluationSummaryDetail>(`${tenders(orgSlug)}/${enc(tenderId)}/evaluation-summary`),

  previewBid: (orgSlug: string, tenderId: string) => apiClient.getBlob(`${tenders(orgSlug)}/${enc(tenderId)}/bid/preview.pdf`),
  compileBid: (orgSlug: string, tenderId: string, ready: boolean) =>
    apiClient.post<CompileResult>(`${tenders(orgSlug)}/${enc(tenderId)}/bid/compile`, { ready }),
  setBidReady: (orgSlug: string, tenderId: string, ready: boolean) =>
    apiClient.post<Tender>(`${tenders(orgSlug)}/${enc(tenderId)}/bid/ready`, { ready }),

  getCharter: (orgSlug: string, projectId: string) => apiClient.get<CharterView>(`${project(orgSlug, projectId)}/charter`),
  getCharterVersion: (orgSlug: string, projectId: string, version: number) =>
    apiClient.get<Charter>(`${project(orgSlug, projectId)}/charter/versions/${version}`),
  saveCharter: (orgSlug: string, projectId: string, body: CharterInput) =>
    apiClient.put<Charter>(`${project(orgSlug, projectId)}/charter`, body),

  listStakeholders: (orgSlug: string, projectId: string, params: { kind?: StakeholderKind; page?: number; limit?: number }) =>
    apiClient.get<StakeholderPage>(`${project(orgSlug, projectId)}/stakeholders`, params as Record<string, unknown>),
  addStakeholder: (orgSlug: string, projectId: string, body: StakeholderInput) =>
    apiClient.post<Stakeholder>(`${project(orgSlug, projectId)}/stakeholders`, body),
  updateStakeholder: (orgSlug: string, projectId: string, id: string, body: StakeholderInput) =>
    apiClient.put<Stakeholder>(`${project(orgSlug, projectId)}/stakeholders/${enc(id)}`, body),
  removeStakeholder: (orgSlug: string, projectId: string, id: string) =>
    apiClient.delete<void>(`${project(orgSlug, projectId)}/stakeholders/${enc(id)}`),
};
