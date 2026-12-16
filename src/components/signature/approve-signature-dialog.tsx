'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { QADialog } from '@/components/qa/qa-dialog';
import { useApprovalSignature } from './use-approval-signature';

interface ApproveSignatureDialogProps {
  open: boolean;
  title: string;
  description?: string;
  /** Extra content above the signature, such as the decision comment. */
  children?: ReactNode;
  confirmLabel?: string;
  loading?: boolean;
  onCancel: () => void;
  /** Runs after a newly drawn signature is saved to the user's account. */
  onConfirm: () => void;
}

/** Approve confirmation that carries the approver's signature (useApprovalSignature). */
export function ApproveSignatureDialog({
  open,
  title,
  description,
  children,
  confirmLabel = 'Approve',
  loading = false,
  onCancel,
  onConfirm,
}: ApproveSignatureDialogProps) {
  const signature = useApprovalSignature({ enabled: open, disabled: loading });
  const busy = loading || signature.saving;

  async function confirm() {
    if (await signature.commit()) onConfirm();
  }

  return (
    <QADialog open={open} onOpenChange={(o) => !o && !busy && onCancel()} title={title} description={description}>
      <div className="space-y-3">
        {children}
        {signature.field}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-11 sm:h-9" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button className="h-11 sm:h-9" onClick={confirm} disabled={busy} data-testid="approve-signature-confirm">
            {signature.saving ? 'Saving signature...' : loading ? 'Approving...' : confirmLabel}
          </Button>
        </div>
      </div>
    </QADialog>
  );
}
