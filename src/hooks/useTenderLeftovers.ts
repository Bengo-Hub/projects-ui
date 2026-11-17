'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { tenderLeftoversApi, type MySectionsParams } from '@/lib/api/tender-leftovers';
import { onMutationError } from '@/lib/api/errors';
import type { CharterInput, EvaluationInput, StakeholderInput, StakeholderKind } from '@/types/tender-leftovers';

// The tender queries live under ['tenders', orgSlug, ...] like useTenders, so a tender refresh
// also refreshes these.
const KEY = 'tenders';
const PAGE = 20;

/** The caller's sections across tenders, 20 a page, with Show more. */
export function useMySections(orgSlug: string, params: Omit<MySectionsParams, 'page' | 'limit'>) {
  const query = useInfiniteQuery({
    queryKey: [KEY, orgSlug, 'my-sections', params],
    queryFn: ({ pageParam }) => tenderLeftoversApi.mySections(orgSlug, { ...params, limit: PAGE, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !!orgSlug,
  });
  return {
    ...query,
    sections: (query.data?.pages ?? []).flatMap((p) => p.data ?? []),
    total: query.data?.pages[0]?.total ?? 0,
  };
}

export function useEvaluationDetails(orgSlug: string, tenderId: string) {
  return useQuery({
    queryKey: [KEY, orgSlug, tenderId, 'evaluations'],
    queryFn: () => tenderLeftoversApi.listEvaluations(orgSlug, tenderId),
    enabled: !!orgSlug && !!tenderId,
  });
}

export function useEvaluationSummaryDetail(orgSlug: string, tenderId: string) {
  return useQuery({
    queryKey: [KEY, orgSlug, tenderId, 'evaluation-summary'],
    queryFn: () => tenderLeftoversApi.evaluationSummary(orgSlug, tenderId),
    enabled: !!orgSlug && !!tenderId,
  });
}

/** Saves the caller's evaluation as a draft or submits it (locked). */
export function useSaveEvaluation(orgSlug: string, tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EvaluationInput) => tenderLeftoversApi.saveEvaluation(orgSlug, tenderId, input),
    onSuccess: (_, input) => {
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug, tenderId, 'evaluations'] });
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug, tenderId, 'evaluation-summary'] });
      toast.success(input.draft ? 'Draft saved' : 'Evaluation submitted');
    },
    onError: onMutationError('The evaluation was not saved'),
  });
}

/** Compiles the approved sections into the next stored version of the bid. */
export function useCompileBid(orgSlug: string, tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ready: boolean) => tenderLeftoversApi.compileBid(orgSlug, tenderId, ready),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug, tenderId] });
      toast.success(`Bid compiled as version ${res.compiled_bid.version}`);
    },
    onError: onMutationError('The bid was not compiled'),
  });
}

export function useSetBidReady(orgSlug: string, tenderId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ready: boolean) => tenderLeftoversApi.setBidReady(orgSlug, tenderId, ready),
    onSuccess: (_, ready) => {
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug, tenderId] });
      toast.success(ready ? 'Marked ready to submit' : 'No longer marked ready');
    },
    onError: onMutationError('The bid was not updated'),
  });
}

const PROJECT_KEY = 'projects';

export function useCharter(orgSlug: string, projectId: string) {
  return useQuery({
    queryKey: [PROJECT_KEY, orgSlug, projectId, 'charter'],
    queryFn: () => tenderLeftoversApi.getCharter(orgSlug, projectId),
    enabled: !!orgSlug && !!projectId,
  });
}

export function useCharterVersion(orgSlug: string, projectId: string, version: number | null) {
  return useQuery({
    queryKey: [PROJECT_KEY, orgSlug, projectId, 'charter', 'version', version],
    queryFn: () => tenderLeftoversApi.getCharterVersion(orgSlug, projectId, version ?? 0),
    enabled: !!orgSlug && !!projectId && !!version,
  });
}

export function useSaveCharter(orgSlug: string, projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CharterInput) => tenderLeftoversApi.saveCharter(orgSlug, projectId, body),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: [PROJECT_KEY, orgSlug, projectId, 'charter'] });
      toast.success(`Charter saved as version ${c.version}`);
    },
    onError: onMutationError('The charter was not saved'),
  });
}

export function useStakeholders(orgSlug: string, projectId: string, kind: StakeholderKind | '') {
  return useQuery({
    queryKey: [PROJECT_KEY, orgSlug, projectId, 'stakeholders', kind],
    queryFn: () => tenderLeftoversApi.listStakeholders(orgSlug, projectId, { ...(kind ? { kind } : {}), limit: 300 }),
    enabled: !!orgSlug && !!projectId,
  });
}

function useStakeholderMutation<V>(orgSlug: string, projectId: string, fn: (v: V) => Promise<unknown>, ok: string, fail: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [PROJECT_KEY, orgSlug, projectId, 'stakeholders'] });
      toast.success(ok);
    },
    onError: onMutationError(fail),
  });
}

export function useAddStakeholder(orgSlug: string, projectId: string) {
  return useStakeholderMutation(orgSlug, projectId, (body: StakeholderInput) => tenderLeftoversApi.addStakeholder(orgSlug, projectId, body), 'Stakeholder added', 'The stakeholder was not added');
}

export function useUpdateStakeholder(orgSlug: string, projectId: string) {
  return useStakeholderMutation(
    orgSlug,
    projectId,
    ({ id, body }: { id: string; body: StakeholderInput }) => tenderLeftoversApi.updateStakeholder(orgSlug, projectId, id, body),
    'Stakeholder saved',
    'The stakeholder was not saved',
  );
}

export function useRemoveStakeholder(orgSlug: string, projectId: string) {
  return useStakeholderMutation(orgSlug, projectId, (id: string) => tenderLeftoversApi.removeStakeholder(orgSlug, projectId, id), 'Stakeholder removed', 'The stakeholder was not removed');
}
