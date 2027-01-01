"use client";

import { Building2, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";

type WorkspaceSummary = {
  slug: string;
  name: string;
};

type Props = {
  currentSlug: string;
  workspaces: WorkspaceSummary[];
};

export function WorkspaceSwitcher({ currentSlug, workspaces }: Props) {
  const router = useRouter();

  return (
    <div className="relative">
      <label htmlFor="workspace-switcher" className="sr-only">
        Switch customer workspace
      </label>
      <Building2
        className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-500"
        aria-hidden="true"
      />
      <select
        id="workspace-switcher"
        value={currentSlug}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "__all__") {
            router.push("/select-workspace");
          } else {
            router.push(`/t/${val}/dashboard`);
          }
        }}
        className="h-9 w-full appearance-none rounded-md border border-slate-200 bg-slate-50 pr-8 pl-8 text-sm font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer"
      >
        {workspaces.map((ws) => (
          <option key={ws.slug} value={ws.slug}>
            {ws.name}
          </option>
        ))}
        <option value="__all__">All workspaces…</option>
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
}
