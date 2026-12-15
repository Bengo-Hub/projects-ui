'use client';

import { useAuthStore } from '@/store/auth';

/**
 * auth-api base for the shared signature components. Each user's signature lives in auth-api,
 * not in Projects; the components add the /api/v1/auth/me/signature paths themselves.
 */
const AUTH_API_BASE = (
  process.env.NEXT_PUBLIC_AUTH_API_URL ||
  process.env.NEXT_PUBLIC_SSO_URL ||
  'https://sso.codevertexafrica.com'
).replace(/\/$/, '');

/** Reads the current access token at call time, so a refreshed token is always used. */
function getAccessToken(): string | null {
  return useAuthStore.getState().session?.accessToken ?? null;
}

/** Props for `@bengo-hub/shared-ui-lib/signature` (`authApiBase`, `getAccessToken`, `userKey`). */
export function useSignatureApi() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  return { authApiBase: AUTH_API_BASE, getAccessToken, userKey: userId };
}
