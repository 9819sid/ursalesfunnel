import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/surface";
import { getCurrentUser } from "@/lib/auth/session";
import { hasPublicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!hasPublicEnv()) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center px-6 py-12">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Supabase configuration required</CardTitle>
            <CardDescription>
              LeadOps Intelligence needs your Supabase Cloud development credentials before sign-in
              can run.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600">
            <p>
              Copy <code className="rounded bg-slate-100 px-1.5 py-0.5">.env.example</code> to{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">.env.local</code> and populate:
            </p>
            <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>`}
            </pre>
            <p>Restart the dev server after saving the file. See README.md for full setup steps.</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect("/select-workspace");
}
