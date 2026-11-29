'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FeatureLock, useFeature } from '@bengo-hub/shared-ui-lib/subscription';
import { TenantAppSidebar } from '@bengo-hub/shared-ui-lib/tenant';
import type { AppSidebarGroup } from '@bengo-hub/shared-ui-lib/navigation';
import { useServicePermissions } from '@/hooks/usePermissions';
import { visibleNav, type HiddenFeature, type NavGroup, type NavItem } from '@/lib/nav';
import { useAuthStore } from '@/store/auth';

/** Element id of the sidebar, for the header menu button's aria-controls and the e2e specs. */
export const SIDEBAR_ID = 'app-sidebar';

/** Which plan features are on. Exempt tenants (platform owner, demo) read every feature as on. */
export function useNavFeatures(): Record<NonNullable<NavItem['subFeature']>, boolean> {
  // The projects workspace (Projects, Tenders, Acceptance) is gated behind `project_management`.
  const project_management = useFeature('project_management');
  const budget_tracking = useFeature('budget_tracking');
  const task_tracking = useFeature('task_tracking');
  const workload_planning = useFeature('workload_planning');
  return { project_management, budget_tracking, task_tracking, workload_planning };
}

/** The nav groups this user may see, from the projects service permissions. */
export function useVisibleNav(): NavGroup[] {
  const { can, isPlatformOwner } = useServicePermissions();
  const time_tracking = useFeature('time_tracking');
  const attendance = useFeature('attendance');
  const on: Record<HiddenFeature, boolean> = { time_tracking, attendance };
  return visibleNav({ can, isPlatformOwner, hasFeature: (f) => on[f] });
}

function humanRole(role: string): string {
  return role.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * The shared tenant sidebar (shared-ui-lib AppSidebar): sticky from 1024px with the icon rail,
 * a drawer below that. Items the plan lacks stay visible behind the shared FeatureLock chip.
 */
export default function Sidebar({
  orgSlug,
  collapsed,
  onCollapsedChange,
  mobileOpen,
  onMobileOpenChange,
}: {
  orgSlug: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { isPlatformOwner, serviceRole, isLoading } = useServicePermissions();
  const nav = useVisibleNav();

  const base = `/${orgSlug}`;
  const groups: AppSidebarGroup[] = nav.map((g) => ({
    label: g.label,
    items: g.items.map((i) => ({
      key: i.path,
      href: `${base}${i.path}`,
      label: i.label,
      icon: i.icon,
      feature: i.subFeature,
    })),
  }));

  return (
    <TenantAppSidebar
      id={SIDEBAR_ID}
      appName="Projects"
      serviceKey="projects"
      brand={{ href: `${base}/dashboard`, badge: isPlatformOwner ? 'Platform' : undefined }}
      groups={groups}
      pathname={pathname}
      loading={isLoading}
      renderFeatureLock={(feature, node) => (
        <FeatureLock feature={feature} mode="badge">
          {node}
        </FeatureLock>
      )}
      LinkComponent={Link}
      user={user ? { name: user.fullName || user.email?.split('@')[0], email: user.email, subtitle: serviceRole ? humanRole(serviceRole) : null } : null}
      onSignOut={() => void logout()}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      mobileOpen={mobileOpen}
      onMobileOpenChange={onMobileOpenChange}
    />
  );
}
