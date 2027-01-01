import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function ReportsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Reports"
      phase="Phase 7"
      workspaceName={ctx.tenant.name}
      description="Funnel conversion, outreach activity, reply outcomes and meetings by customer, campaign and operator."
    />
  );
}
