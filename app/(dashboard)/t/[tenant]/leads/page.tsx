import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function LeadsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Leads & Review Queue"
      phase="Phase 2 & 4"
      workspaceName={ctx.tenant.name}
      description="Lead scoring breakdown, evidence verification, human review queue and activity timeline."
    />
  );
}
