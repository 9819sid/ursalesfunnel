import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function ResearchConfigsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="ICP Builder"
      phase="Phase 2"
      workspaceName={ctx.tenant.name}
      description="Versioned Ideal Customer Profile criteria, exclusions, weights and custom research questions."
    />
  );
}
