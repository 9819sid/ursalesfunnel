import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function ResearchRunsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Research Runs"
      phase="Phase 3–4"
      workspaceName={ctx.tenant.name}
      description="Start, monitor and retry asynchronous n8n research workflows with mock mode support."
    />
  );
}
