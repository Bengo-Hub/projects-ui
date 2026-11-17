import { apiClient } from './client';
import type { CalendarConnection, CalendarProvider, CalendarSettings, ProviderStatus } from '@/lib/integrations/calendars';

// Calendar sync (sprint 9), projects-api docs/api.md "Calendars". Every route acts on the signed-in
// person's own connection (projects.integrations.view).

function base(orgSlug: string) {
  return `/api/v1/${orgSlug}/calendars`;
}

export const calendarsApi = {
  status: (orgSlug: string) => apiClient.get<{ providers: ProviderStatus[] }>(base(orgSlug)).then((r) => r.providers),
  /** The provider's consent page for this person (PKCE, single use state). */
  connect: (orgSlug: string, provider: CalendarProvider) =>
    apiClient.post<{ authorization_url: string }>(`${base(orgSlug)}/${provider}/connect`, {}).then((r) => r.authorization_url),
  complete: (orgSlug: string, state: string, code: string) =>
    apiClient.post<CalendarConnection>(`${base(orgSlug)}/oauth/complete`, { state, code }),
  updateSettings: (orgSlug: string, provider: CalendarProvider, settings: CalendarSettings) =>
    apiClient.put<CalendarConnection>(`${base(orgSlug)}/${provider}/settings`, settings),
  syncNow: (orgSlug: string, provider: CalendarProvider) => apiClient.post<unknown>(`${base(orgSlug)}/${provider}/sync`, {}),
  /** Removes the pushed events too unless keepEvents. */
  disconnect: (orgSlug: string, provider: CalendarProvider, keepEvents = false) =>
    apiClient.delete<void>(`${base(orgSlug)}/${provider}${keepEvents ? '?remove_events=false' : ''}`),
};
