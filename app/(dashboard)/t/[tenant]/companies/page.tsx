import { PlannedModule } from "@/components/layout/planned-module";
import { getTenantContext } from "@/lib/permissions/tenant";

export default async function CompaniesPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  return (
    <PlannedModule
      title="Companies & Contacts"
      phase="Phase 2"
      workspaceName={ctx.tenant.name}
      description="Tenant-scoped company directory, contacts, CSV import validation, deduplication and sourced evidence."
    />
  );
}
