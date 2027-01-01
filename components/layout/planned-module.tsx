import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/surface";

type Props = {
  title: string;
  phase: string;
  description: string;
  workspaceName: string;
};

export function PlannedModule({ title, phase, description, workspaceName }: Props) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{workspaceName}</p>
        </div>
        <Badge variant="warning">Scheduled for {phase}</Badge>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Not yet enabled in Phase 1</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          This route is authenticated and tenant-isolated inside your workspace shell. Feature
          tables, APIs and UI for this module will be added in {phase} after Phase 1 review.
        </CardContent>
      </Card>
    </div>
  );
}
