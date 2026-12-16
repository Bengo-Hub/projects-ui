'use client';

import { useState, type ReactNode } from 'react';
import { SavedSignatureField, useMySignature, type SignatureCaptureValue } from '@bengo-hub/shared-ui-lib/signature';
import { useSignatureApi } from '@/hooks/use-signature-api';

interface ApprovalSignature {
  /** The signature field with its notes, or null while not enabled. */
  field: ReactNode;
  /** True while a new signature is being saved. */
  saving: boolean;
  /**
   * Saves a newly drawn signature to the user's account. Await it before sending the decision;
   * false means it could not be saved (the field says so) and the decision must not be sent.
   */
  commit: () => Promise<boolean>;
}

/**
 * The signer's signature inside any decision form. It belongs to the user's Codevertex account
 * (auth-api) and projects-api reads it from there when it records the decision, so a new one is
 * saved to the account first. Signing is never required: a decision without a signature goes ahead
 * and its PDF shows a blank signature line.
 */
export function useApprovalSignature({
  enabled,
  disabled = false,
  noun = 'approval',
}: {
  enabled: boolean;
  disabled?: boolean;
  /** What is being signed, as the notes call it. */
  noun?: 'approval' | 'decision';
}): ApprovalSignature {
  const api = useSignatureApi();
  const signature = useMySignature({ ...api, withImage: false, enabled });
  const [value, setValue] = useState<SignatureCaptureValue | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset when it is switched off, during render (React's pattern for state that follows a prop).
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled);
    if (!enabled) {
      setValue(null);
      setError(null);
    }
  }

  async function commit() {
    setError(null);
    if (!enabled || !value?.dataUrl || !value.saveToProfile) return true;
    try {
      await signature.save(value.dataUrl);
      return true;
    } catch {
      setError('Your signature could not be saved. Try again, or clear it to go ahead without a signature.');
      return false;
    }
  }

  const field = enabled ? (
    <div className="space-y-3">
      <SavedSignatureField
        {...api}
        mode="capture"
        label="Your signature"
        disabled={disabled || signature.isSaving}
        onChange={setValue}
        onError={setError}
      />
      {value?.useSaved && <p className="text-xs text-muted-foreground">Your saved signature will be attached to this {noun}.</p>}
      {signature.isReady && !signature.exists && !value?.dataUrl && (
        <p className="text-xs text-muted-foreground">
          Sign once and it is saved to your account, then attached to this and every later approval. You can also go ahead without
          signing.
        </p>
      )}
      {!!value?.dataUrl && !value.saveToProfile && (
        <p className="text-xs text-warning">
          Only a signature saved to your account can be attached. Keep &ldquo;Save to my account&rdquo; ticked to sign this {noun}.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  ) : null;

  return { field, saving: signature.isSaving, commit };
}
