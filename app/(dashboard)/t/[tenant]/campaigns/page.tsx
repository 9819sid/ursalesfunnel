import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function CampaignsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Campaigns & Sequences"
      phase="Phase 5–6"
      workspaceName={ctx.tenant.name}
      description="Multi-step outreach cadences, templates, human-approved email drafts and stop rules."
    />
  );
}
