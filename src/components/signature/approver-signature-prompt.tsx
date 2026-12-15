'use client';

import { SignatureRequestPrompt } from '@bengo-hub/shared-ui-lib/signature';
import { useServicePermissions } from '@/hooks/usePermissions';
import { useSignatureApi } from '@/hooks/use-signature-api';
import { PERMS } from '@/lib/auth/permissions';
import { useAuthStore } from '@/store/auth';

/** Permissions that let someone approve something that keeps an approver signature. */
const APPROVER_PERMISSIONS = [PERMS.changeApprovals, PERMS.tendersManage];

/**
 * Asks an approver once for their signature when their account has none. It never shows for
 * people without an approval permission. "Not now" hides it until the next session; once saved,
 * the signature lives on their Codevertex account and it never asks again. A section reviewer
 * without these permissions is still asked in the approve dialog itself.
 */
export function ApproverSignaturePrompt() {
  const api = useSignatureApi();
  const authenticated = useAuthStore((s) => s.status === 'authenticated');
  const { can } = useServicePermissions();
  const enabled = authenticated && !!api.userKey && can(APPROVER_PERMISSIONS);
  return <SignatureRequestPrompt {...api} enabled={enabled} />;
}
