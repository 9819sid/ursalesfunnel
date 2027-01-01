"use client";

import {
  BarChart3,
  Building,
  CheckSquare,
  Compass,
  LayoutDashboard,
  LogOut,
  Send,
  Settings,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { signOut } from "@/app/(auth)/login/actions";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/surface";
import { ROLE_LABELS, type TenantRole } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";

type NavItem = {
  segment: string;
  label: string;
  icon: typeof LayoutDashboard;
  phase?: string;
};

const NAV_ITEMS: NavItem[] = [
  { segment: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { segment: "research-configs", label: "ICP Builder", icon: SlidersHorizontal, phase: "P2" },
  { segment: "research-runs", label: "Research Runs", icon: Compass, phase: "P3" },
  { segment: "companies", label: "Companies", icon: Building, phase: "P2" },
  { segment: "leads", label: "Leads & Review", icon: UserCheck, phase: "P2" },
  { segment: "campaigns", label: "Campaigns", icon: Send, phase: "P5" },
  { segment: "tasks", label: "Task Center", icon: CheckSquare, phase: "P5" },
  { segment: "reports", label: "Reports", icon: BarChart3, phase: "P7" },
  { segment: "settings", label: "Settings", icon: Settings },
];

type Props = {
  tenantSlug: string;
  tenantName: string;
  role: TenantRole;
  userEmail: string;
  workspaces: { slug: string; name: string }[];
  children: ReactNode;
};

export function AppShell({
  tenantSlug,
  tenantName,
  role,
  userEmail,
  workspaces,
  children,
}: Props) {
  const pathname = usePathname();
  const base = `/t/${tenantSlug}`;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            LeadOps Intelligence
          </p>
          <div className="mt-3">
            <WorkspaceSwitcher currentSlug={tenantSlug} workspaces={workspaces} />
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const href = `${base}/${item.segment}`;
            const active = pathname === href || pathname.startsWith(`${href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.segment}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.phase ? (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                      active ? "bg-slate-700 text-slate-200" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {item.phase}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3">
            <p className="truncate text-xs font-medium text-slate-900" title={userEmail}>
              {userEmail}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="info">{ROLE_LABELS[role]}</Badge>
              <span className="truncate text-xs text-slate-500">{tenantName}</span>
            </div>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm" className="w-full">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
