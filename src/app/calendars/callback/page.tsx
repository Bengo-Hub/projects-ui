'use client';

import { Suspense, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CONNECT_ORG_KEY, callbackTarget, parseCallback } from '@/lib/integrations/calendars';
import { useAuthStore } from '@/store/auth';

/**
 * The fixed redirect URL registered on the Google and Microsoft OAuth apps. It holds no session of
 * its own: it hands the code and state to the Calendars page of the organisation that started the
 * connect (remembered in this tab), which completes it signed in.
 */
function CallbackContent() {
  const router = useRouter();
  const search = useSearchParams();
  const target = useMemo(() => {
    let org: string | null = null;
    try {
      org = sessionStorage.getItem(CONNECT_ORG_KEY);
    } catch {
      org = null;
    }
    // A tab that lost its session storage falls back to the signed-in person's own organisation;
    // the API still checks the state belongs to them there.
    org = org || useAuthStore.getState().user?.tenant_slug || null;
    return callbackTarget(org, parseCallback(search ?? new URLSearchParams()));
  }, [search]);

  useEffect(() => {
    if (!target) return;
    try {
      sessionStorage.removeItem(CONNECT_ORG_KEY);
    } catch {
      // Nothing to clear.
    }
    router.replace(target);
  }, [target, router]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-2 px-4 text-center">
      {target ? (
        <p className="text-sm text-muted-foreground">Connecting your calendar</p>
      ) : (
        <>
          <h1 className="text-lg font-semibold">Open Calendars again</h1>
          <p className="text-sm text-muted-foreground">
            This tab did not start the connection. Go to Settings, Calendars in projects and choose Connect.
          </p>
        </>
      )}
    </main>
  );
}

export default function CalendarCallbackPage() {
  return (
    <Suspense fallback={null}>
      <CallbackContent />
    </Suspense>
  );
}
