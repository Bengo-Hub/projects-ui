'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { calendarsApi } from '@/lib/api/calendars';
import { errorBody, onMutationError } from '@/lib/api/errors';
import { calendarErrorText, type CalendarProvider, type CalendarSettings } from '@/lib/integrations/calendars';

const KEY = 'calendars';

export function useCalendarStatus(orgSlug: string) {
  return useQuery({ queryKey: [KEY, orgSlug], queryFn: () => calendarsApi.status(orgSlug), enabled: !!orgSlug });
}

/** The error text for a failed calendar call, from the API's code. */
export function calendarError(err: unknown): string {
  return calendarErrorText(errorBody(err)?.code);
}

export function useConnectCalendar(orgSlug: string) {
  return useMutation({
    mutationFn: (provider: CalendarProvider) => calendarsApi.connect(orgSlug, provider),
    onError: (err) => toast.error(calendarError(err)),
  });
}

export function useCompleteCalendar(orgSlug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ state, code }: { state: string; code: string }) => calendarsApi.complete(orgSlug, state, code),
    onSuccess: () => {
      toast.success('Calendar connected. Your dates will appear shortly.');
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug] });
    },
  });
}

export function useCalendarSettings(orgSlug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ provider, settings }: { provider: CalendarProvider; settings: CalendarSettings }) =>
      calendarsApi.updateSettings(orgSlug, provider, settings),
    onSuccess: () => {
      toast.success('Saved. Your calendar is being updated.');
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug] });
    },
    onError: onMutationError('The settings could not be saved.'),
  });
}

export function useSyncCalendarNow(orgSlug: string) {
  return useMutation({
    mutationFn: (provider: CalendarProvider) => calendarsApi.syncNow(orgSlug, provider),
    onSuccess: () => toast.success('Sync started.'),
    onError: onMutationError('The sync could not be started.'),
  });
}

export function useDisconnectCalendar(orgSlug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ provider, keepEvents }: { provider: CalendarProvider; keepEvents: boolean }) =>
      calendarsApi.disconnect(orgSlug, provider, keepEvents),
    onSuccess: () => {
      toast.success('Calendar disconnected.');
      void qc.invalidateQueries({ queryKey: [KEY, orgSlug] });
    },
    onError: onMutationError('The calendar could not be disconnected.'),
  });
}
