'use client';

import { toast } from 'sonner';
import { CheckCircle2, Eye, FileStack } from 'lucide-react';
import { PdfPreview, useDocumentPreview } from '@bengo-hub/shared-ui-lib/documents';
import { formatDateTime } from '@bengo-hub/shared-ui-lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCompileBid, useSetBidReady } from '@/hooks/useTenderLeftovers';
import { tenderLeftoversApi } from '@/lib/api/tender-leftovers';
import { compiledBidOf } from '@/lib/tenders/leftovers';
import type { Tender } from '@/types';

/**
 * The compiled bid (US-1.9): a preview of the approved sections as one PDF, compiling it as the
 * next stored version (it lands in the tender's documents), and the ready to submit mark on the
 * latest version. Sections not approved yet are left out of the PDF and counted.
 */
export function CompiledBidCard({
  orgSlug,
  tender,
  approved,
  pending,
  canManage,
  open,
}: {
  orgSlug: string;
  tender: Tender;
  approved: number;
  pending: number;
  canManage: boolean;
  open: boolean;
}) {
  const compiled = compiledBidOf(tender.metadata as unknown as Record<string, unknown> | undefined);
  const compile = useCompileBid(orgSlug, tender.id);
  const ready = useSetBidReady(orgSlug, tender.id);
  const { openPreview, previewProps } = useDocumentPreview({ onError: (m: string) => toast.error(m) });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileStack className="h-4 w-4" aria-hidden />
          Compiled bid
        </CardTitle>
        {compiled?.ready && (
          <span className="flex items-center gap-1 text-xs font-medium text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Version {compiled.version} is ready to submit
          </span>
        )}
      </CardHeader>
      <CardContent className="space-y-3 pt-0 text-sm">
        <p className="text-muted-foreground">
          {approved === 0
            ? 'Approve at least one section to compile the bid.'
            : `${approved === 1 ? '1 approved section goes' : `${approved} approved sections go`} into the PDF${pending > 0 ? `; ${pending} not yet approved ${pending === 1 ? 'is' : 'are'} left out` : ''}. Supporting files are named, not merged.`}
        </p>
        {compiled && (
          <p data-testid="compiled-version">
            Version {compiled.version}: {compiled.file_name}, {formatDateTime(compiled.compiled_at)}
            {compiled.skipped > 0 ? ` (${compiled.skipped} section${compiled.skipped === 1 ? '' : 's'} left out)` : ''}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            disabled={approved === 0}
            onClick={() =>
              void openPreview(() => tenderLeftoversApi.previewBid(orgSlug, tender.id), {
                fileName: `${tender.number} bid preview.pdf`,
                title: 'Bid preview (not stored)',
              })
            }
          >
            <Eye className="h-4 w-4" aria-hidden />
            Preview
          </Button>
          {canManage && open && (
            <Button className="h-11 sm:h-9" disabled={approved === 0 || compile.isPending} onClick={() => compile.mutate(false)}>
              {compile.isPending ? 'Compiling...' : compiled ? `Compile version ${compiled.version + 1}` : 'Compile the bid'}
            </Button>
          )}
          {canManage && compiled && (
            <Button variant="outline" className="h-11 sm:h-9" disabled={ready.isPending} onClick={() => ready.mutate(!compiled.ready)}>
              {compiled.ready ? 'Unmark ready' : `Mark version ${compiled.version} ready`}
            </Button>
          )}
        </div>
      </CardContent>
      <PdfPreview {...previewProps} />
    </Card>
  );
}
