import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function TasksPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Task Center"
      phase="Phase 5"
      workspaceName={ctx.tenant.name}
      description="Human-executed LinkedIn connection/message tasks and sales-leader call assignments."
    />
  );
}
