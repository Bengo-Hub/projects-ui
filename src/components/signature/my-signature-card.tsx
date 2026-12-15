'use client';

import { SavedSignatureField } from '@bengo-hub/shared-ui-lib/signature';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { useSignatureApi } from '@/hooks/use-signature-api';

/**
 * The signed-in user's saved signature, managed on their Codevertex account (auth-api). The same
 * signature is used on Projects approvals and in every other Codevertex app.
 */
export function MySignatureCard() {
  const api = useSignatureApi();
  if (!api.userKey) return null;
  return (
    <Card data-testid="my-signature-card">
      <CardContent className="p-4">
        <h2 className="text-sm font-semibold">My signature</h2>
        <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
          Attached when you approve change requests and tender sections. It is kept on your Codevertex account, so every
          Codevertex app uses the same one.
        </p>
        <SavedSignatureField
          {...api}
          mode="manage"
          label="Signature"
          onSaved={() => toast.success('Signature saved')}
          onDeleted={() => toast.success('Signature deleted')}
          onError={(message) => toast.error(message)}
        />
      </CardContent>
    </Card>
  );
}
