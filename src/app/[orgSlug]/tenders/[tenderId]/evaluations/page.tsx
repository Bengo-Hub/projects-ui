'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Lock, Pencil, Star } from 'lucide-react';
import { formatDate } from '@bengo-hub/shared-ui-lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { ErrorBanner } from '@/components/ui/error-banner';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { CountRow } from '@/components/common/list-parts';
import { RichTextField, RichTextView } from '@/components/common/rich-text';
import { QADialog } from '@/components/qa/qa-dialog';
import { TenderNav } from '@/components/tenders/tender-nav';
import { useTender, useTenderCommittees } from '@/hooks/useTenders';
import { useEvaluationDetails, useEvaluationSummaryDetail, useSaveEvaluation } from '@/hooks/useTenderLeftovers';
import { useServicePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/auth';
import { PERMS } from '@/lib/auth/permissions';
import {
  AREA_LABEL,
  EVALUATION_AREAS,
  RECOMMENDATIONS,
  RECOMMENDATION_LABEL,
  SWOT_KEYS,
  SWOT_LABEL,
  VOTES,
  VOTE_LABEL,
  committeeSeat,
  evaluationError,
  evaluationScore,
  evaluationsOpen,
  linesToList,
  listToLines,
} from '@/lib/tenders/leftovers';
import type { EvaluationArea, EvaluationDetail, EvaluationRecommendation, EvaluationVote, Swot } from '@/types/tender-leftovers';

const inputClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm';

interface FormState {
  score: string;
  areas: Record<EvaluationArea, string>;
  recommendation: EvaluationRecommendation | '';
  vote: EvaluationVote | '';
  swot: Record<keyof Swot, string>;
  notes: string;
}

function initialForm(e: EvaluationDetail | null): FormState {
  const areas = e?.metadata?.area_scores ?? {};
  const swot = e?.metadata?.swot ?? {};
  return {
    score: e && e.score ? String(e.score) : '',
    areas: {
      financial: areas.financial?.toString() ?? '',
      technical: areas.technical?.toString() ?? '',
      resource: areas.resource?.toString() ?? '',
      risk: areas.risk?.toString() ?? '',
    },
    recommendation: e?.metadata?.recommendation ?? '',
    vote: (e?.vote as EvaluationVote | undefined) ?? '',
    swot: {
      strengths: listToLines(swot.strengths),
      weaknesses: listToLines(swot.weaknesses),
      opportunities: listToLines(swot.opportunities),
      threats: listToLines(swot.threats),
    },
    notes: e?.notes ?? '',
  };
}

/**
 * The caller's evaluation (US-1.5): an overall score or the four area scores, a recommendation,
 * a SWOT, the vote for a voting seat, and notes. Save as draft keeps it open and private; Submit
 * locks it. Mounted with a key per draft, so the form starts from the draft without an effect.
 */
function EvaluationDialog({
  orgSlug,
  tenderId,
  draft,
  canVote,
  onClose,
}: {
  orgSlug: string;
  tenderId: string;
  draft: EvaluationDetail | null;
  canVote: boolean;
  onClose: () => void;
}) {
  const [f, setF] = useState<FormState>(() => initialForm(draft));
  const [error, setError] = useState<string | null>(null);
  const save = useSaveEvaluation(orgSlug, tenderId);

  const areaScores = useMemo(() => {
    const out: Partial<Record<EvaluationArea, number>> = {};
    for (const a of EVALUATION_AREAS) if (f.areas[a].trim() !== '') out[a] = Number(f.areas[a]);
    return out;
  }, [f.areas]);
  const score = evaluationScore(f.score.trim() === '' ? 0 : Number(f.score), areaScores);

  function send(asDraft: boolean) {
    const swot: Swot = {};
    for (const k of SWOT_KEYS) swot[k] = linesToList(f.swot[k]);
    const input = {
      score: f.score.trim() === '' ? 0 : Number(f.score),
      area_scores: areaScores,
      recommendation: f.recommendation,
      vote: canVote ? f.vote : '',
      swot,
      notes: f.notes,
      draft: asDraft,
    };
    const problem = evaluationError(input);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    save.mutate(input, { onSuccess: onClose });
  }

  return (
    <QADialog open onOpenChange={(o) => !o && onClose()} title="Your evaluation" description="Drafts stay private until you submit. A submitted evaluation is locked." className="sm:max-w-2xl">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          send(false);
        }}
      >
        <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <legend className="mb-2 text-sm font-medium">Area scores (0 to 100)</legend>
          {EVALUATION_AREAS.map((a) => (
            <label key={a} className="block text-sm">
              <span className="mb-1 block text-xs text-muted-foreground">{AREA_LABEL[a]}</span>
              <input
                type="number"
                min={0}
                max={100}
                inputMode="decimal"
                className={inputClass}
                value={f.areas[a]}
                onChange={(e) => setF((s) => ({ ...s, areas: { ...s.areas, [a]: e.target.value } }))}
              />
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Overall score</span>
            <input
              type="number"
              min={0}
              max={100}
              inputMode="decimal"
              className={inputClass}
              placeholder={Object.keys(areaScores).length ? `Area average: ${score}` : '0 to 100'}
              value={f.score}
              onChange={(e) => setF((s) => ({ ...s, score: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Recommendation</span>
            <select className={inputClass} value={f.recommendation} onChange={(e) => setF((s) => ({ ...s, recommendation: e.target.value as EvaluationRecommendation | '' }))}>
              <option value="">None yet</option>
              {RECOMMENDATIONS.map((r) => (
                <option key={r} value={r}>
                  {RECOMMENDATION_LABEL[r]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {canVote ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Your vote</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {(['', ...VOTES] as (EvaluationVote | '')[]).map((v) => (
                <label key={v || 'none'} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm sm:min-h-9">
                  <input type="radio" name="vote" checked={f.vote === v} onChange={() => setF((s) => ({ ...s, vote: v }))} />
                  {v ? VOTE_LABEL[v] : 'No vote'}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="text-xs text-muted-foreground">Only voting committee members (not observers) cast a vote.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {SWOT_KEYS.map((k) => (
            <label key={k} className="block text-sm">
              <span className="mb-1 block font-medium">{SWOT_LABEL[k]}</span>
              <textarea
                rows={3}
                className={inputClass}
                placeholder="One per line"
                value={f.swot[k]}
                onChange={(e) => setF((s) => ({ ...s, swot: { ...s.swot, [k]: e.target.value } }))}
              />
            </label>
          ))}
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium">Notes</span>
          <RichTextField value={f.notes} onChange={(html) => setF((s) => ({ ...s, notes: html }))} ariaLabel="Notes" />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => send(true)} disabled={save.isPending}>
            Save draft
          </Button>
          <Button type="submit" className="h-11 sm:h-9" disabled={save.isPending}>
            Submit and lock
          </Button>
        </div>
      </form>
    </QADialog>
  );
}

function EvaluationCard({ ev }: { ev: EvaluationDetail }) {
  const areas = ev.metadata?.area_scores ?? {};
  const swot = ev.metadata?.swot ?? {};
  const rec = ev.metadata?.recommendation;
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-lg font-bold">{ev.score}</span>
          <span className="text-xs text-muted-foreground">/ 100</span>
          <span className="truncate text-sm font-medium">{ev.evaluator_name || 'A committee member'}</span>
          {ev.status === 'draft' && <Badge status="draft">Your draft</Badge>}
          {ev.vote && <Badge status={ev.vote === 'yes' ? 'approved' : ev.vote === 'no' ? 'rejected' : 'pending'}>Vote: {VOTE_LABEL[ev.vote]}</Badge>}
          {rec && <Badge variant="outline">{RECOMMENDATION_LABEL[rec]}</Badge>}
        </div>
        <span className="text-xs text-muted-foreground">{formatDate(ev.submitted_at ?? ev.evaluated_at)}</span>
      </div>
      <div className="mt-2 h-1.5 w-full rounded-full bg-muted">
        <div
          className={`h-1.5 rounded-full ${ev.score >= 70 ? 'bg-success' : ev.score >= 40 ? 'bg-warning' : 'bg-destructive'}`}
          style={{ width: `${Math.min(ev.score, 100)}%` }}
        />
      </div>
      {Object.keys(areas).length > 0 && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          {EVALUATION_AREAS.filter((a) => areas[a] !== undefined).map((a) => (
            <div key={a} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{AREA_LABEL[a]}</dt>
              <dd className="font-medium">{areas[a]}</dd>
            </div>
          ))}
        </dl>
      )}
      {SWOT_KEYS.some((k) => (swot[k] ?? []).length > 0) && (
        <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
          {SWOT_KEYS.filter((k) => (swot[k] ?? []).length > 0).map((k) => (
            <div key={k}>
              <p className="font-medium">{SWOT_LABEL[k]}</p>
              <ul className="list-disc pl-4 text-muted-foreground">
                {(swot[k] ?? []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {ev.notes && <RichTextView value={ev.notes} className="mt-2 text-xs text-muted-foreground" />}
    </div>
  );
}

/**
 * The committee's evaluations (US-1.5): the summary with votes and recommendations, the caller's
 * own evaluation (a draft they can keep editing, or locked once submitted) and everyone's
 * submitted evaluations. A committee member evaluates; a tender manager may evaluate without a
 * seat; only a voting seat votes.
 */
export default function EvaluationsPage() {
  const params = useParams();
  const orgSlug = (params?.orgSlug as string) ?? '';
  const tenderId = (params?.tenderId as string) ?? '';
  const me = useAuthStore((s) => s.user?.id ?? '');
  const { can } = useServicePermissions();
  const tender = useTender(orgSlug, tenderId);
  const committees = useTenderCommittees(orgSlug, tenderId);
  const list = useEvaluationDetails(orgSlug, tenderId);
  const summary = useEvaluationSummaryDetail(orgSlug, tenderId);
  const [editing, setEditing] = useState(false);

  const evaluations = useMemo(() => list.data?.data ?? [], [list.data]);
  const mine = evaluations.find((e) => e.evaluator_id === me) ?? null;
  const others = evaluations.filter((e) => e.status === 'submitted' && e !== mine);
  const seat = committeeSeat(committees.data?.data, me);
  const open = tender.data ? evaluationsOpen(tender.data.status) : false;
  const canEvaluate = open && (seat.seated || can(PERMS.tendersManage)) && (!mine || mine.status === 'draft');

  if (tender.isLoading || list.isLoading) return <PageLoading />;
  if (tender.isError || list.isError) return <ErrorBanner message="The evaluations could not be loaded." />;

  const s = summary.data;
  const action = canEvaluate ? (
    <Button className="h-11 sm:h-9" onClick={() => setEditing(true)}>
      <Pencil className="h-4 w-4" aria-hidden />
      {mine ? 'Continue your draft' : 'Evaluate'}
    </Button>
  ) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Evaluations"
        subtitle={s && s.count > 0 ? `Average score ${s.average_score} of 100 from ${s.count}` : tender.data?.title}
        back={{ href: `/${orgSlug}/tenders/${tenderId}`, label: 'Tender' }}
        className="mb-0"
        actions={action}
      />
      <TenderNav orgSlug={orgSlug} tenderId={tenderId} />

      {s && s.count > 0 && (
        <CountRow
          items={[
            { label: 'Submitted', value: s.count },
            { label: 'Votes yes', value: s.votes?.yes ?? 0 },
            { label: 'Votes no', value: s.votes?.no ?? 0 },
            { label: 'Abstained', value: s.votes?.abstain ?? 0 },
          ]}
        />
      )}
      {s && s.count > 0 && (s.area_averages || s.recommendations) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Committee view</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 pt-0 sm:grid-cols-2">
            <dl className="space-y-1 text-sm">
              {EVALUATION_AREAS.map((a) => (
                <div key={a} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{AREA_LABEL[a]}</dt>
                  <dd className="font-medium">{s.area_averages?.[a] ?? '-'}</dd>
                </div>
              ))}
            </dl>
            <dl className="space-y-1 text-sm">
              {RECOMMENDATIONS.map((r) => (
                <div key={r} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{RECOMMENDATION_LABEL[r]}</dt>
                  <dd className="font-medium">{s.recommendations?.[r] ?? 0}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}

      {mine && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-sm">Your evaluation</CardTitle>
            {mine.status === 'submitted' && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" aria-hidden />
                Submitted and locked
              </span>
            )}
          </CardHeader>
          <CardContent className="pt-0">
            <EvaluationCard ev={mine} />
          </CardContent>
        </Card>
      )}

      {others.length === 0 && !mine ? (
        <EmptyState
          icon={Star}
          title="No evaluations yet"
          description={canEvaluate ? 'Score the tender, give your recommendation and, on a voting seat, your vote.' : 'Evaluations show here once the committee submits them.'}
          action={action}
        />
      ) : (
        others.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">The committee ({others.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {others.map((ev) => (
                <EvaluationCard key={ev.id} ev={ev} />
              ))}
            </CardContent>
          </Card>
        )
      )}

      {editing && (
        <EvaluationDialog
          key={mine?.id ?? 'new'}
          orgSlug={orgSlug}
          tenderId={tenderId}
          draft={mine && mine.status === 'draft' ? mine : null}
          canVote={seat.canVote}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
